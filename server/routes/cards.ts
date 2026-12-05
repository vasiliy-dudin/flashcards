import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { normalizeCategories } from '../../shared/categories.js'
import { categorizeByRules } from '../../shared/category-rules.js'
import { db } from '../db/index.js'
import { cards } from '../db/schema.js'
import { generateAudio } from '../services/tts.js'
import { generationQueue } from '../services/generationQueue.js'
import {
  applyBulkReviews,
  applyReview,
  countNewCardsIntroducedSince,
  resetCardProgress,
} from '../services/reviews.js'
import { isReviewRequest, isTimeZone } from '../services/reviewValidation.js'

type CardInsert = typeof cards.$inferInsert

const REQUIRED_FIELDS = [
  'id', 'word', 'definition', 'examples', 'dictionary', 'aiExample',
  'deckId', 'tags', 'interval', 'dueDate', 'createdAt', 'inReview', 'archived',
] as const

function isCardBody(value: unknown): value is CardInsert {
  if (typeof value !== 'object' || value === null) return false
  const obj = value as Record<string, unknown>
  return REQUIRED_FIELDS.every(field => field in obj)
}

function readCustomPrompt(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null) return undefined
  const value = (body as Record<string, unknown>).customPrompt
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

// Categories in a patch come from a manual edit; marking the card classified keeps AI from overwriting them
function withManualCategories(patch: Partial<CardInsert>): Partial<CardInsert> {
  if (!('categories' in patch)) return patch
  const values: unknown = patch.categories
  return {
    ...patch,
    categories: normalizeCategories(Array.isArray(values) ? values : []),
    classifiedAt: new Date().toISOString(),
  }
}

const app = new Hono()

app.get('/', (c) => {
  const rows = db.select().from(cards).all()
  return c.json(rows)
})

// The client sends the start of its local day, so the server needs no time zone arithmetic
app.get('/new-introduced', (c) => {
  const since = c.req.query('since') ?? ''
  if (Number.isNaN(Date.parse(since))) return c.json({ error: 'Query must have since=<ISO timestamp>' }, 400)
  return c.json({ count: countNewCardsIntroducedSince(new Date(since)) })
})

app.post('/', async (c) => {
  let body: unknown
  try { body = await c.req.json() } catch {
    return c.json({ error: 'Invalid JSON body' }, 400)
  }
  if (!isCardBody(body)) {
    return c.json({ error: 'Missing required card fields' }, 400)
  }
  try {
    // Clients from before the FSRS state fields omit dueAt; a new card is due immediately.
    // Categories always start from the rules; AI classification refines them afterwards.
    const values: CardInsert = {
      ...body,
      dueAt: body.dueAt ?? new Date().toISOString(),
      categories: categorizeByRules(body.word, body.definition),
      classifiedAt: null,
    }
    const [row] = db.insert(cards).values(values).returning().all()
    if (!row.audioUrl) {
      generateAudio(row.word).then((result) => {
        if ('degraded' in result) {
          console.error(`[cards] Background audio failed for "${row.word}":`, result.error)
        } else {
          db.update(cards).set({ audioUrl: result.audioUrl }).where(eq(cards.id, row.id)).run()
        }
      }).catch((err: unknown) => {
        console.error('[cards] Background audio threw:', err)
      })
    }
    return c.json(row, 201)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[cards] POST insert failed:', message)
    return c.json({ error: `DB insert failed: ${message}` }, 500)
  }
})

app.put('/:id', async (c) => {
  const id = c.req.param('id')
  let body: unknown
  try { body = await c.req.json() } catch {
    return c.json({ error: 'Invalid JSON body' }, 400)
  }
  if (typeof body !== 'object' || body === null) {
    return c.json({ error: 'Patch must be an object' }, 400)
  }
  const patch = withManualCategories(body as Partial<CardInsert>)
  try {
    const [row] = db.update(cards).set(patch).where(eq(cards.id, id)).returning().all()
    if (row === undefined) return c.json({ error: 'Card not found' }, 404)
    return c.json(row)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[cards] PUT update failed:', message)
    return c.json({ error: `DB update failed: ${message}` }, 500)
  }
})

app.post('/:id/regenerate-example', async (c) => {
  const id = c.req.param('id')
  const card = db.select().from(cards).where(eq(cards.id, id)).get()
  if (!card) return c.json({ error: 'Card not found' }, 404)

  const body: unknown = await c.req.json().catch(() => null)
  const customPrompt = readCustomPrompt(body)

  try {
    const result = await generationQueue.enqueue(card.word, customPrompt)
    const [row] = db.update(cards).set({ aiExample: result.aiExample }).where(eq(cards.id, id)).returning().all()
    if (!row) return c.json({ error: 'Card not found' }, 404)
    return c.json(row)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[cards] regenerate-example failed:', card.word, message)
    return c.json({ error: message }, 503)
  }
})

app.post('/:id/generate-content', async (c) => {
  const id = c.req.param('id')
  const card = db.select().from(cards).where(eq(cards.id, id)).get()
  if (!card) return c.json({ error: 'Card not found' }, 404)

  const body: unknown = await c.req.json().catch(() => null)
  const customPrompt = readCustomPrompt(body)

  try {
    const result = await generationQueue.enqueue(card.word, customPrompt)
    const [row] = db.update(cards)
      .set({ dictionary: result.dictionary, aiExample: result.aiExample })
      .where(eq(cards.id, id))
      .returning()
      .all()
    if (!row) return c.json({ error: 'Card not found' }, 404)
    return c.json(row)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[cards] generate-content failed:', card.word, message)
    return c.json({ error: message }, 503)
  }
})

app.delete('/:id', (c) => {
  const id = c.req.param('id')
  const [row] = db.delete(cards).where(eq(cards.id, id)).returning().all()
  if (row === undefined) return c.json({ error: 'Card not found' }, 404)
  return c.body(null, 204)
})

app.post('/:id/review', async (c) => {
  let body: unknown
  try { body = await c.req.json() } catch {
    return c.json({ error: 'Invalid JSON body' }, 400)
  }
  const request: unknown = typeof body === 'object' && body !== null ? { ...body, cardId: c.req.param('id') } : body
  if (!isReviewRequest(request)) {
    return c.json({ error: 'Review must have reviewId, rating 1–4, reviewTime and timeZone' }, 400)
  }
  try {
    const result = await applyReview(request)
    if (result.status === 'card-not-found') return c.json({ error: 'Card not found' }, 404)
    return c.json(result)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[cards] POST review failed:', request.cardId, message)
    return c.json({ error: `Review failed: ${message}` }, 500)
  }
})

app.post('/:id/reset-progress', async (c) => {
  const id = c.req.param('id')
  const body: unknown = await c.req.json().catch(() => null)
  const timeZone = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).timeZone : undefined
  if (!isTimeZone(timeZone)) return c.json({ error: 'Body must be { timeZone } with an IANA time zone' }, 400)
  try {
    const row = resetCardProgress(id, timeZone)
    if (!row) return c.json({ error: 'Card not found' }, 404)
    return c.json(row)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[cards] POST reset-progress failed:', id, message)
    return c.json({ error: `Reset failed: ${message}` }, 500)
  }
})

app.post('/bulk-review', async (c) => {
  let body: unknown
  try { body = await c.req.json() } catch {
    return c.json({ error: 'Invalid JSON body' }, 400)
  }
  if (typeof body !== 'object' || body === null || !Array.isArray((body as Record<string, unknown>).reviews)) {
    return c.json({ error: 'Body must be { reviews: [] }' }, 400)
  }
  const statuses = await applyBulkReviews((body as { reviews: unknown[] }).reviews)
  // Older clients clear their whole offline queue on any 2xx, so a failed entry must fail the request
  const httpStatus = statuses.includes('error') ? 500 : 200
  return c.json({ statuses }, httpStatus)
})

export default app
