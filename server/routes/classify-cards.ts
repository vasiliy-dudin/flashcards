import { Hono } from 'hono'
import { classifyCards } from '../services/classifyCards.js'

/** Most cards per request: the client sends larger selections in parts so each request ends quickly */
export const MAX_CLASSIFY_IDS = 50

interface ClassifyRequest {
  ids: string[]
  force: boolean
}

function parseClassifyRequest(body: unknown): ClassifyRequest | null {
  if (typeof body !== 'object' || body === null) return null
  const { ids, force } = body as Record<string, unknown>
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_CLASSIFY_IDS) return null
  const values: unknown[] = ids
  if (!values.every((id): id is string => typeof id === 'string')) return null
  if (force !== undefined && typeof force !== 'boolean') return null
  return { ids: [...new Set(values)], force: force ?? false }
}

const app = new Hono()

app.post('/', async (c) => {
  const body: unknown = await c.req.json().catch(() => null)
  const request = parseClassifyRequest(body)
  if (!request) {
    return c.json({ error: `Body must be { ids: string[] (1–${MAX_CLASSIFY_IDS}), force?: boolean }` }, 400)
  }
  return c.json(await classifyCards(request.ids, { force: request.force }))
})

export default app
