// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import app, { MAX_CLASSIFY_IDS } from './classify-cards.js'

vi.mock('../services/classifyCards.js', () => ({
  classifyCards: vi.fn().mockResolvedValue({ cards: [], failedIds: [] }),
}))

import { classifyCards } from '../services/classifyCards.js'

async function postClassify(body: unknown): Promise<Response> {
  return app.request('/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('POST /api/cards/classify', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('classifies the requested cards without forcing by default', async () => {
    const res = await postClassify({ ids: ['a', 'b', 'a'] })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ cards: [], failedIds: [] })
    expect(classifyCards).toHaveBeenCalledWith(['a', 'b'], { force: false })
  })

  it('passes force through', async () => {
    await postClassify({ ids: ['a'], force: true })

    expect(classifyCards).toHaveBeenCalledWith(['a'], { force: true })
  })

  it.each([
    ['no body', null],
    ['no ids', {}],
    ['empty ids', { ids: [] }],
    ['a non-string id', { ids: ['a', 1] }],
    ['too many ids', { ids: Array.from({ length: MAX_CLASSIFY_IDS + 1 }, (_, i) => `id-${i}`) }],
    ['a non-boolean force', { ids: ['a'], force: 'yes' }],
  ])('returns 400 for %s', async (_label, body) => {
    const res = await postClassify(body)

    expect(res.status).toBe(400)
    expect(classifyCards).not.toHaveBeenCalled()
  })
})
