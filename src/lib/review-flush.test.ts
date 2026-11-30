import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import 'fake-indexeddb/auto'

import { addPendingReview, db, loadPendingReviews, type LegacyPendingReview, type RatedPendingReview } from './offline-store'
import { flushPendingReviews } from './review-flush'

const CONFIG = { fsrsTargetRetention: 0.9, fsrsParameters: [0.2, 1.3], maxIntervalDays: 365, applyFuzzing: true }

function makeRatedReview(id: string, reviewedAt = '2026-11-30T10:00:00.000Z'): RatedPendingReview {
  return { id, cardId: `card-${id}`, reviewedAt, rating: 3, config: CONFIG, timeZone: 'Europe/Moscow' }
}

const LEGACY_REVIEW: LegacyPendingReview = {
  id: 'legacy-1',
  cardId: 'card-legacy',
  interval: 5,
  dueDate: '2026-12-05',
  reviewedAt: '2026-11-29T10:00:00.000Z',
  stability: 4.2,
}

function mockServerResponse(body: unknown, status = 200): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function sentReviews(fetchMock: ReturnType<typeof vi.fn>): unknown[] {
  const init = fetchMock.mock.calls[0][1] as RequestInit
  return (JSON.parse(init.body as string) as { reviews: unknown[] }).reviews
}

beforeEach(async () => {
  await db.pendingReviews.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('flushPendingReviews', () => {
  it('does not call the server when nothing is queued', async () => {
    const fetchMock = mockServerResponse({ statuses: [] })
    expect(await flushPendingReviews()).toBe(0)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends rated reviews as ratings and legacy reviews in their original format', async () => {
    await addPendingReview(makeRatedReview('r1'))
    await db.pendingReviews.add(LEGACY_REVIEW)
    const fetchMock = mockServerResponse({ statuses: ['applied', 'applied'] })
    await flushPendingReviews()
    expect(sentReviews(fetchMock)).toEqual(expect.arrayContaining([
      {
        reviewId: 'r1', cardId: 'card-r1', rating: 3, reviewTime: '2026-11-30T10:00:00.000Z',
        config: CONFIG, timeZone: 'Europe/Moscow',
      },
      { id: 'card-legacy', interval: 5, dueDate: '2026-12-05', stability: 4.2 },
    ]))
  })

  it('removes settled reviews and keeps failed ones queued', async () => {
    for (const id of ['applied', 'duplicate', 'stale', 'missing', 'invalid', 'error']) {
      await addPendingReview(makeRatedReview(id))
    }
    const queued = await loadPendingReviews()
    const statusById: Record<string, string> = {
      applied: 'applied', duplicate: 'duplicate', stale: 'stale', missing: 'card-not-found', invalid: 'invalid', error: 'error',
    }
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    mockServerResponse({ statuses: queued.map(review => statusById[review.id]) }, 500)

    expect(await flushPendingReviews()).toBe(2)
    expect((await loadPendingReviews()).map(review => review.id).sort()).toEqual(['error', 'invalid'])
  })

  it('keeps every review when the server response has no statuses', async () => {
    await addPendingReview(makeRatedReview('r1'))
    mockServerResponse({ error: 'Unauthorized' }, 401)
    await expect(flushPendingReviews()).rejects.toThrow('bulk-review failed: 401')
    expect(await loadPendingReviews()).toHaveLength(1)
  })
})
