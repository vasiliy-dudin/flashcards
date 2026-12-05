// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { eq } from 'drizzle-orm'
import { db } from '../db/index.js'
import { cards, reviewLogs } from '../db/schema.js'
import app from './cards.js'

vi.mock('../services/generationQueue.js', () => ({
  generationQueue: { enqueue: vi.fn() },
}))

vi.mock('../services/tts.js', () => ({
  generateAudio: vi.fn().mockResolvedValue({ audioUrl: '/audio/test.mp3' }),
}))

import { generationQueue } from '../services/generationQueue.js'

const TEST_CARD_ID = 'test-regenerate-example-card'

function insertTestCard(overrides: Partial<typeof cards.$inferInsert> = {}): void {
  db.insert(cards).values({
    id: TEST_CARD_ID,
    word: 'serendipity',
    definition: 'a happy accident',
    examples: [],
    dictionary: { transcription: '', meanings: [] },
    aiExample: 'Old example sentence.',
    audioUrl: null,
    deckId: 'test-deck',
    tags: [],
    interval: 1,
    dueDate: '2099-01-01',
    createdAt: '2099-01-01',
    inReview: false,
    archived: false,
    stability: null,
    difficulty: null,
    ...overrides,
  }).run()
}

describe('POST /api/cards/:id/regenerate-example', () => {
  beforeEach(() => {
    db.delete(cards).where(eq(cards.id, TEST_CARD_ID)).run()
  })

  afterEach(() => {
    db.delete(cards).where(eq(cards.id, TEST_CARD_ID)).run()
    vi.clearAllMocks()
  })

  it('returns 404 when the card does not exist', async () => {
    const res = await app.request(`/${TEST_CARD_ID}/regenerate-example`, { method: 'POST' })

    expect(res.status).toBe(404)
    expect(generationQueue.enqueue).not.toHaveBeenCalled()
  })

  it('regenerates and persists only aiExample, leaving other fields untouched', async () => {
    insertTestCard()
    vi.mocked(generationQueue.enqueue).mockResolvedValue({
      dictionary: { transcription: '/ignored/', meanings: ['ignored'] },
      aiExample: 'A brand new example sentence.',
    })

    const res = await app.request(`/${TEST_CARD_ID}/regenerate-example`, { method: 'POST' })

    expect(res.status).toBe(200)
    const json = await res.json() as typeof cards.$inferSelect
    expect(json.aiExample).toBe('A brand new example sentence.')
    expect(json.dictionary).toEqual({ transcription: '', meanings: [] })
    expect(generationQueue.enqueue).toHaveBeenCalledWith('serendipity', undefined)
  })

  it('passes a customPrompt from the request body through to the queue', async () => {
    insertTestCard()
    vi.mocked(generationQueue.enqueue).mockResolvedValue({
      dictionary: { transcription: '', meanings: [] },
      aiExample: 'A custom example sentence.',
    })

    const res = await app.request(`/${TEST_CARD_ID}/regenerate-example`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customPrompt: 'Use a nautical theme' }),
    })

    expect(res.status).toBe(200)
    expect(generationQueue.enqueue).toHaveBeenCalledWith('serendipity', 'Use a nautical theme')
  })

  it('returns 503 and leaves the existing aiExample untouched when generation fails', async () => {
    insertTestCard()
    vi.mocked(generationQueue.enqueue).mockRejectedValue(new Error('Daily generation limit reached'))

    const res = await app.request(`/${TEST_CARD_ID}/regenerate-example`, { method: 'POST' })

    expect(res.status).toBe(503)
    const json = await res.json() as { error: string }
    expect(json.error).toBe('Daily generation limit reached')

    const row = db.select().from(cards).where(eq(cards.id, TEST_CARD_ID)).get()
    expect(row?.aiExample).toBe('Old example sentence.')
  })
})

const GENERATE_CONTENT_CARD_ID = 'test-generate-content-card'

function insertEmptyTestCard(overrides: Partial<typeof cards.$inferInsert> = {}): void {
  db.insert(cards).values({
    id: GENERATE_CONTENT_CARD_ID,
    word: 'ephemeral',
    definition: 'lasting a short time',
    examples: [],
    dictionary: { transcription: '', meanings: [] },
    aiExample: '',
    audioUrl: null,
    deckId: 'test-deck',
    tags: [],
    interval: 1,
    dueDate: '2099-01-01',
    createdAt: '2099-01-01',
    inReview: false,
    archived: false,
    stability: null,
    difficulty: null,
    ...overrides,
  }).run()
}

describe('POST /api/cards/:id/generate-content', () => {
  beforeEach(() => {
    db.delete(cards).where(eq(cards.id, GENERATE_CONTENT_CARD_ID)).run()
  })

  afterEach(() => {
    db.delete(cards).where(eq(cards.id, GENERATE_CONTENT_CARD_ID)).run()
    vi.clearAllMocks()
  })

  it('returns 404 when the card does not exist', async () => {
    const res = await app.request(`/${GENERATE_CONTENT_CARD_ID}/generate-content`, { method: 'POST' })

    expect(res.status).toBe(404)
    expect(generationQueue.enqueue).not.toHaveBeenCalled()
  })

  it('generates and persists both dictionary and aiExample', async () => {
    insertEmptyTestCard()
    vi.mocked(generationQueue.enqueue).mockResolvedValue({
      dictionary: { transcription: '/ɪˈfemərəl/', meanings: ['lasting for a very short time'] },
      aiExample: 'The beauty of cherry blossoms is ephemeral.',
    })

    const res = await app.request(`/${GENERATE_CONTENT_CARD_ID}/generate-content`, { method: 'POST' })

    expect(res.status).toBe(200)
    const json = await res.json() as typeof cards.$inferSelect
    expect(json.dictionary).toEqual({ transcription: '/ɪˈfemərəl/', meanings: ['lasting for a very short time'] })
    expect(json.aiExample).toBe('The beauty of cherry blossoms is ephemeral.')
    expect(generationQueue.enqueue).toHaveBeenCalledWith('ephemeral', undefined)
  })

  it('passes a customPrompt from the request body through to the queue', async () => {
    insertEmptyTestCard()
    vi.mocked(generationQueue.enqueue).mockResolvedValue({
      dictionary: { transcription: '', meanings: [] },
      aiExample: 'A custom example sentence.',
    })

    const res = await app.request(`/${GENERATE_CONTENT_CARD_ID}/generate-content`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customPrompt: 'Use a nautical theme' }),
    })

    expect(res.status).toBe(200)
    expect(generationQueue.enqueue).toHaveBeenCalledWith('ephemeral', 'Use a nautical theme')
  })

  it('returns 503 and leaves existing data untouched when generation fails', async () => {
    insertEmptyTestCard()
    vi.mocked(generationQueue.enqueue).mockRejectedValue(new Error('Daily generation limit reached'))

    const res = await app.request(`/${GENERATE_CONTENT_CARD_ID}/generate-content`, { method: 'POST' })

    expect(res.status).toBe(503)
    const json = await res.json() as { error: string }
    expect(json.error).toBe('Daily generation limit reached')

    const row = db.select().from(cards).where(eq(cards.id, GENERATE_CONTENT_CARD_ID)).get()
    expect(row?.dictionary).toEqual({ transcription: '', meanings: [] })
    expect(row?.aiExample).toBe('')
  })
})

const REVIEW_CARD_ID = 'test-review-route-card'

const REVIEW_BODY = {
  rating: 3,
  reviewTime: '2026-11-30T10:00:00.000Z',
  timeZone: 'UTC',
}

function postJson(path: string, body: unknown): Promise<Response> {
  return Promise.resolve(app.request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }))
}

function cleanUpReviewCard(): void {
  db.delete(cards).where(eq(cards.id, REVIEW_CARD_ID)).run()
  db.delete(reviewLogs).where(eq(reviewLogs.cardId, REVIEW_CARD_ID)).run()
}

function insertReviewCard(): void {
  db.insert(cards).values({
    id: REVIEW_CARD_ID,
    word: 'ubiquitous',
    definition: 'found everywhere',
    examples: [],
    dictionary: { transcription: '', meanings: [] },
    aiExample: '',
    audioUrl: null,
    deckId: 'test-deck',
    tags: [],
    interval: 0,
    dueDate: '2026-11-30',
    createdAt: '2026-11-30',
    inReview: true,
    archived: false,
    stability: null,
    difficulty: null,
    dueAt: '2026-11-30T09:00:00.000Z',
  }).run()
}

describe('POST /api/cards/:id/review', () => {
  beforeEach(cleanUpReviewCard)
  afterEach(cleanUpReviewCard)

  it('returns the card scheduled by the server', async () => {
    insertReviewCard()
    const res = await postJson(`/${REVIEW_CARD_ID}/review`, { ...REVIEW_BODY, reviewId: 'test-route-review-1' })
    expect(res.status).toBe(200)
    const json = await res.json() as { status: string; card: typeof cards.$inferSelect }
    expect(json.status).toBe('applied')
    expect(json.card.reps).toBe(1)
  })

  it('returns 400 for a malformed review', async () => {
    insertReviewCard()
    const res = await postJson(`/${REVIEW_CARD_ID}/review`, { ...REVIEW_BODY, reviewId: 'test-route-review-2', rating: 7 })
    expect(res.status).toBe(400)
  })

  it('returns 404 when the card does not exist', async () => {
    const res = await postJson(`/${REVIEW_CARD_ID}/review`, { ...REVIEW_BODY, reviewId: 'test-route-review-3' })
    expect(res.status).toBe(404)
  })
})

describe('POST /api/cards/bulk-review', () => {
  beforeEach(cleanUpReviewCard)
  afterEach(cleanUpReviewCard)

  it('returns a status for every queued review', async () => {
    insertReviewCard()
    const res = await postJson('/bulk-review', {
      reviews: [{ ...REVIEW_BODY, reviewId: 'test-route-review-4', cardId: REVIEW_CARD_ID }, { broken: true }],
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ statuses: ['applied', 'invalid'] })
  })
})

describe('POST /api/cards', () => {
  beforeEach(cleanUpReviewCard)
  afterEach(cleanUpReviewCard)

  it('makes a card from an older client without dueAt due immediately', async () => {
    const res = await postJson('/', {
      id: REVIEW_CARD_ID, word: 'ubiquitous', definition: 'found everywhere', examples: [],
      dictionary: { transcription: '', meanings: [] }, aiExample: '', deckId: 'test-deck', tags: [],
      interval: 1, dueDate: '2026-11-30', createdAt: '2026-11-30', inReview: false, archived: false,
    })
    expect(res.status).toBe(201)
    const json = await res.json() as typeof cards.$inferSelect
    expect(json.dueAt).not.toBeNull()
    expect(json.state).toBe(0)
  })

  it('sets categories from the rules and ignores categories sent by the client', async () => {
    const res = await postJson('/', {
      id: REVIEW_CARD_ID, word: 'pass out', definition: 'потерять сознание', examples: [],
      dictionary: { transcription: '', meanings: [] }, aiExample: '', deckId: 'test-deck', tags: [],
      interval: 1, dueDate: '2026-11-30', createdAt: '2026-11-30', inReview: false, archived: false,
      categories: ['Formal'], classifiedAt: '2026-11-30T10:00:00.000Z',
    })
    expect(res.status).toBe(201)
    const json = await res.json() as typeof cards.$inferSelect
    expect(json.categories).toEqual(['Phrasal Verbs'])
    expect(json.classifiedAt).toBeNull()
  })
})

describe('PUT /api/cards/:id', () => {
  beforeEach(() => {
    db.delete(cards).where(eq(cards.id, TEST_CARD_ID)).run()
  })

  afterEach(() => {
    db.delete(cards).where(eq(cards.id, TEST_CARD_ID)).run()
  })

  async function putJson(body: unknown): Promise<typeof cards.$inferSelect> {
    const res = await app.request(`/${TEST_CARD_ID}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    expect(res.status).toBe(200)
    return await res.json() as typeof cards.$inferSelect
  }

  it('normalizes manually edited categories and marks the card classified', async () => {
    insertTestCard({ categories: ['General'] })

    const json = await putJson({ categories: ['General', 'Informal', 'Slang'] })

    expect(json.categories).toEqual(['Informal'])
    expect(json.classifiedAt).not.toBeNull()
  })

  it('leaves categories and classifiedAt alone when the patch has no categories', async () => {
    insertTestCard({ categories: ['Phrasal Verbs'] })

    const json = await putJson({ inReview: true })

    expect(json.categories).toEqual(['Phrasal Verbs'])
    expect(json.classifiedAt).toBeNull()
  })
})

describe('POST /api/cards/:id/reset-progress', () => {
  beforeEach(cleanUpReviewCard)
  afterEach(cleanUpReviewCard)

  it('returns the reset card', async () => {
    insertReviewCard()
    const res = await postJson(`/${REVIEW_CARD_ID}/reset-progress`, { timeZone: 'Europe/Moscow' })
    expect(res.status).toBe(200)
    expect((await res.json() as typeof cards.$inferSelect).state).toBe(0)
  })

  it('returns 400 without a valid time zone', async () => {
    insertReviewCard()
    expect((await postJson(`/${REVIEW_CARD_ID}/reset-progress`, { timeZone: 'Mars/Olympus' })).status).toBe(400)
  })

  it('returns 404 when the card does not exist', async () => {
    expect((await postJson(`/${REVIEW_CARD_ID}/reset-progress`, { timeZone: 'UTC' })).status).toBe(404)
  })
})

describe('GET /api/cards/new-introduced', () => {
  it('returns the count of new cards answered since the given moment', async () => {
    const res = await app.request(`/new-introduced?since=${encodeURIComponent('2026-11-30T00:00:00.000Z')}`)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ count: expect.any(Number) })
  })

  it('returns 400 without a valid since timestamp', async () => {
    expect((await app.request('/new-introduced?since=yesterday')).status).toBe(400)
  })
})
