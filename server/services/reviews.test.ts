// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { eq, inArray } from 'drizzle-orm'
import { db } from '../db/index.js'
import { cards, reviewLogs } from '../db/schema.js'
import {
  applyBulkReviews,
  applyReview,
  countNewCardsIntroducedSince,
  InvalidReviewConfigError,
  resetCardProgress,
} from './reviews.js'
import type { ReviewRequest } from './reviewValidation.js'

const CARD_ID = 'test-reviews-card'
const MISSING_CARD_ID = 'test-reviews-missing-card'
const STATE_NEW = 0
const STATE_LEARNING = 1
const STATE_REVIEW = 2
const NOW = new Date('2026-11-30T10:00:00.000Z')
const MS_PER_HOUR = 3_600_000

const FSRS6_WEIGHTS = [
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796,
  1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542,
]

let reviewCounter = 0

function makeRequest(overrides: Partial<ReviewRequest> = {}): ReviewRequest {
  reviewCounter += 1
  return {
    reviewId: `test-review-${reviewCounter}`,
    cardId: CARD_ID,
    rating: 3,
    reviewTime: NOW.toISOString(),
    config: { fsrsTargetRetention: 0.9, fsrsParameters: FSRS6_WEIGHTS, maxIntervalDays: 365, applyFuzzing: false },
    timeZone: 'UTC',
    ...overrides,
  }
}

function insertNewCard(overrides: Partial<typeof cards.$inferInsert> = {}): void {
  db.insert(cards).values({
    id: CARD_ID,
    word: 'serendipity',
    definition: 'a happy accident',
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
    state: STATE_NEW,
    dueAt: NOW.toISOString(),
    ...overrides,
  }).run()
}

function readCard(): typeof cards.$inferSelect | undefined {
  return db.select().from(cards).where(eq(cards.id, CARD_ID)).get()
}

function readLogs(): Array<typeof reviewLogs.$inferSelect> {
  return db.select().from(reviewLogs).where(eq(reviewLogs.cardId, CARD_ID)).all()
}

function cleanUp(): void {
  db.delete(cards).where(eq(cards.id, CARD_ID)).run()
  db.delete(reviewLogs).where(inArray(reviewLogs.cardId, [CARD_ID, MISSING_CARD_ID])).run()
}

describe('applyReview', () => {
  beforeEach(() => {
    cleanUp()
    insertNewCard()
  })
  afterEach(cleanUp)

  it('schedules the card and logs the review in one step', async () => {
    const request = makeRequest()
    const result = await applyReview(request, NOW)
    expect(result.status).toBe('applied')
    expect(readCard()).toMatchObject({ state: STATE_LEARNING, reps: 1, lastReviewAt: NOW.toISOString() })
    expect(readLogs()).toEqual([expect.objectContaining({ id: request.reviewId, rating: 3, state: STATE_NEW })])
  })

  it('ignores a review sent again with the same id', async () => {
    const request = makeRequest()
    await applyReview(request, NOW)
    const cardAfterFirst = readCard()
    const result = await applyReview(request, new Date(NOW.getTime() + MS_PER_HOUR))
    expect(result.status).toBe('duplicate')
    expect(readCard()).toEqual(cardAfterFirst)
    expect(readLogs()).toHaveLength(1)
  })

  it('logs a review older than the last one without rolling the card back', async () => {
    await applyReview(makeRequest({ reviewTime: NOW.toISOString() }), NOW)
    const cardAfterNewer = readCard()
    const olderTime = new Date(NOW.getTime() - MS_PER_HOUR).toISOString()
    const result = await applyReview(makeRequest({ rating: 1, reviewTime: olderTime }), NOW)
    expect(result.status).toBe('stale')
    expect(readCard()).toEqual(cardAfterNewer)
    expect(readLogs()).toHaveLength(2)
  })

  it('uses the server time when the device clock is ahead', async () => {
    const future = new Date(NOW.getTime() + 24 * MS_PER_HOUR).toISOString()
    await applyReview(makeRequest({ reviewTime: future }), NOW)
    expect(readLogs()[0].reviewTime).toBe(NOW.toISOString())
  })

  it('writes the legacy due date in the reviewer time zone', async () => {
    const lateEvening = new Date('2026-11-30T22:00:00.000Z')
    await applyReview(makeRequest({ rating: 4, reviewTime: lateEvening.toISOString(), timeZone: 'Europe/Moscow' }), lateEvening)
    const card = readCard()
    expect(card?.state).toBe(STATE_REVIEW)
    const dueAt = new Date(card?.dueAt ?? '')
    expect(card?.dueDate).toBe(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow' }).format(dueAt))
  })

  it('reports a missing card without logging', async () => {
    const result = await applyReview(makeRequest({ cardId: MISSING_CARD_ID }), NOW)
    expect(result.status).toBe('card-not-found')
    expect(db.select().from(reviewLogs).where(eq(reviewLogs.cardId, MISSING_CARD_ID)).all()).toHaveLength(0)
  })

  it('rejects invalid FSRS settings without writing anything', async () => {
    const cardBefore = readCard()
    const request = makeRequest({ config: { ...makeRequest().config, fsrsParameters: [1, 2, 3] } })
    await expect(applyReview(request, NOW)).rejects.toBeInstanceOf(InvalidReviewConfigError)
    expect(readCard()).toEqual(cardBefore)
    expect(readLogs()).toHaveLength(0)
  })
})

describe('applyBulkReviews', () => {
  beforeEach(() => {
    cleanUp()
    insertNewCard()
  })
  afterEach(cleanUp)

  it('applies reviews in time order and returns statuses in input order', async () => {
    const later = makeRequest({ reviewTime: new Date(NOW.getTime() + MS_PER_HOUR).toISOString() })
    const earlier = makeRequest({ reviewTime: NOW.toISOString() })
    const statuses = await applyBulkReviews([later, earlier], new Date(NOW.getTime() + 2 * MS_PER_HOUR))
    expect(statuses).toEqual(['applied', 'applied'])
    expect(readCard()?.reps).toBe(2)
  })

  it('applies a legacy offline review and fills the FSRS state fields', async () => {
    const statuses = await applyBulkReviews([{ id: CARD_ID, interval: 5, dueDate: '2026-12-05', stability: 4.2, difficulty: 6 }], NOW)
    expect(statuses).toEqual(['applied'])
    expect(readCard()).toMatchObject({
      interval: 5,
      dueDate: '2026-12-05',
      stability: 4.2,
      difficulty: 6,
      state: STATE_REVIEW,
      scheduledDays: 5,
      dueAt: '2026-12-05T00:00:00.000Z',
      lastReviewAt: '2026-11-30T00:00:00.000Z',
    })
  })

  it('marks malformed entries invalid and still applies the rest', async () => {
    const statuses = await applyBulkReviews([{ nonsense: true }, makeRequest()], NOW)
    expect(statuses).toEqual(['invalid', 'applied'])
  })
})

describe('resetCardProgress', () => {
  beforeEach(() => {
    cleanUp()
    insertNewCard({
      state: STATE_REVIEW, stability: 30, difficulty: 6, reps: 5, lapses: 1, scheduledDays: 25,
      interval: 25, lastReviewAt: '2026-11-01T10:00:00.000Z', dueAt: '2026-11-26T10:00:00.000Z',
    })
  })
  afterEach(cleanUp)

  it('makes the card New and due now, clearing its memory state', () => {
    const card = resetCardProgress(CARD_ID, 'UTC', NOW)
    expect(card).toMatchObject({
      state: STATE_NEW, stability: null, difficulty: null, reps: 0, lapses: 0,
      scheduledDays: 0, lastReviewAt: null, dueAt: NOW.toISOString(), dueDate: '2026-11-30',
    })
  })

  it('logs the reset with the state the card had before', () => {
    resetCardProgress(CARD_ID, 'UTC', NOW)
    expect(readLogs()).toEqual([expect.objectContaining({
      rating: 0, reviewTime: NOW.toISOString(), state: STATE_REVIEW, stability: 30, difficulty: 6,
    })])
  })

  it('returns null for a missing card', () => {
    expect(resetCardProgress(MISSING_CARD_ID, 'UTC', NOW)).toBeNull()
  })

  it('treats an offline review made before the reset as stale', async () => {
    resetCardProgress(CARD_ID, 'UTC', NOW)
    const beforeReset = new Date(NOW.getTime() - MS_PER_HOUR).toISOString()
    const result = await applyReview(makeRequest({ reviewTime: beforeReset }), NOW)
    expect(result.status).toBe('stale')
    expect(readCard()).toMatchObject({ state: STATE_NEW, reps: 0 })
  })
})

describe('countNewCardsIntroducedSince', () => {
  beforeEach(() => {
    cleanUp()
    insertNewCard()
  })
  afterEach(cleanUp)

  it('counts a card once when it is answered for the first time and again later', async () => {
    await applyReview(makeRequest({ reviewTime: NOW.toISOString() }), NOW)
    const later = new Date(NOW.getTime() + MS_PER_HOUR)
    await applyReview(makeRequest({ reviewTime: later.toISOString() }), later)
    expect(countNewCardsIntroducedSince(new Date(NOW.getTime() - MS_PER_HOUR))).toBe(1)
  })

  it('ignores first answers before the given moment and progress resets', async () => {
    await applyReview(makeRequest({ reviewTime: NOW.toISOString() }), NOW)
    resetCardProgress(CARD_ID, 'UTC', new Date(NOW.getTime() + MS_PER_HOUR))
    expect(countNewCardsIntroducedSince(new Date(NOW.getTime() + 30 * 60_000))).toBe(0)
  })
})
