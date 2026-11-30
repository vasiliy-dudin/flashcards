// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest'
import {
  createFsrsScheduler,
  createNewCardSchedule,
  createReviewLog,
  previewDueTimes,
  reviewCard,
  toLocalDateString,
  type FsrsConfig,
  type FsrsScheduler,
  type SchedulableCard,
} from './fsrs'

const STATE_NEW = 0
const STATE_LEARNING = 1
const STATE_REVIEW = 2
const STATE_RELEARNING = 3

const MS_PER_MINUTE = 60_000
const MS_PER_DAY = 86_400_000
const NOW = new Date('2026-11-30T10:00:00.000Z')
const REVIEW_ID = 'review-1'

// Default FSRS-6 weights, the same as DEFAULT_SETTINGS.fsrsParameters on the client
const FSRS6_WEIGHTS = [
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796,
  1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542,
]

const TEST_CONFIG: FsrsConfig = {
  fsrsTargetRetention: 0.9,
  fsrsParameters: FSRS6_WEIGHTS,
  maxIntervalDays: 365,
  applyFuzzing: false,
}

function daysBefore(date: Date, days: number): string {
  return new Date(date.getTime() - days * MS_PER_DAY).toISOString()
}

function makeNewCard(): SchedulableCard {
  return { id: 'card-1', ...createNewCardSchedule(NOW) }
}

function makeReviewCard(overrides: Partial<SchedulableCard> = {}): SchedulableCard {
  return {
    id: 'card-1',
    state: STATE_REVIEW,
    dueAt: NOW.toISOString(),
    lastReviewAt: daysBefore(NOW, 7),
    stability: 7,
    difficulty: 5,
    reps: 3,
    lapses: 0,
    scheduledDays: 7,
    learningStep: 0,
    interval: 7,
    dueDate: NOW.toISOString().slice(0, 10),
    ...overrides,
  }
}

describe('createNewCardSchedule', () => {
  it('returns a New card that is due immediately', () => {
    expect(createNewCardSchedule(NOW)).toMatchObject({
      state: STATE_NEW,
      dueAt: NOW.toISOString(),
      lastReviewAt: null,
      stability: null,
      difficulty: null,
      reps: 0,
      lapses: 0,
      dueDate: toLocalDateString(NOW),
    })
  })
})

describe('reviewCard', () => {
  let scheduler: FsrsScheduler

  beforeAll(async () => {
    scheduler = await createFsrsScheduler(TEST_CONFIG)
  })

  it('moves a New card graded Good to the 10-minute learning step', () => {
    const { schedule } = reviewCard(scheduler, makeNewCard(), { grade: 3, now: NOW, reviewId: REVIEW_ID })
    expect(schedule).toMatchObject({
      state: STATE_LEARNING,
      learningStep: 1,
      reps: 1,
      dueAt: new Date(NOW.getTime() + 10 * MS_PER_MINUTE).toISOString(),
      lastReviewAt: NOW.toISOString(),
    })
  })

  it('graduates a New card graded Easy straight to Review', () => {
    const { schedule } = reviewCard(scheduler, makeNewCard(), { grade: 4, now: NOW, reviewId: REVIEW_ID })
    expect(schedule.state).toBe(STATE_REVIEW)
    expect(schedule.scheduledDays).toBeGreaterThanOrEqual(1)
    expect(schedule.interval).toBe(Math.round(schedule.scheduledDays))
    expect(schedule.dueDate).toBe(toLocalDateString(new Date(schedule.dueAt ?? '')))
  })

  it('logs the state before the review with the client review id', () => {
    const { log } = reviewCard(scheduler, makeNewCard(), { grade: 3, now: NOW, reviewId: REVIEW_ID })
    expect(log).toEqual({
      id: REVIEW_ID,
      cardId: 'card-1',
      rating: 3,
      reviewTime: NOW.toISOString(),
      state: STATE_NEW,
      stability: null,
      difficulty: null,
      dueAt: NOW.toISOString(),
      lastReviewAt: null,
      scheduledDays: 0,
      learningStep: 0,
    })
  })

  it('sends a forgotten Review card to the 10-minute relearning step', () => {
    const { schedule } = reviewCard(scheduler, makeReviewCard(), { grade: 1, now: NOW, reviewId: REVIEW_ID })
    expect(schedule).toMatchObject({
      state: STATE_RELEARNING,
      lapses: 1,
      dueAt: new Date(NOW.getTime() + 10 * MS_PER_MINUTE).toISOString(),
    })
    expect(schedule.stability).toBeLessThan(7)
  })

  it('grows stability and the interval of a Review card recalled on time', () => {
    const { schedule, log } = reviewCard(scheduler, makeReviewCard(), { grade: 3, now: NOW, reviewId: REVIEW_ID })
    expect(schedule.state).toBe(STATE_REVIEW)
    expect(schedule.stability).toBeGreaterThan(7)
    expect(schedule.scheduledDays).toBeGreaterThan(7)
    expect(log).toMatchObject({ state: STATE_REVIEW, stability: 7, difficulty: 5, scheduledDays: 7 })
  })

  it('estimates memory state for a card with legacy progress but no FSRS state', () => {
    const legacyCard = makeReviewCard({ stability: null, difficulty: null, scheduledDays: 7 })
    const { schedule, log } = reviewCard(scheduler, legacyCard, { grade: 3, now: NOW, reviewId: REVIEW_ID })
    expect(log).toMatchObject({ stability: 7, difficulty: 5 })
    expect(schedule.state).toBe(STATE_REVIEW)
    expect(schedule.scheduledDays).toBeGreaterThan(7)
  })

  it('caps the interval at maxIntervalDays', async () => {
    const cappedScheduler = await createFsrsScheduler({ ...TEST_CONFIG, maxIntervalDays: 30 })
    const matureCard = makeReviewCard({ stability: 300, difficulty: 1, lastReviewAt: daysBefore(NOW, 300) })
    const { schedule } = reviewCard(cappedScheduler, matureCard, { grade: 4, now: NOW, reviewId: REVIEW_ID })
    expect(schedule.scheduledDays).toBeLessThanOrEqual(30)
  })

  it('falls back to the legacy due date when dueAt is missing', () => {
    const card = makeReviewCard({ dueAt: null, dueDate: '2026-11-28' })
    const { log } = reviewCard(scheduler, card, { grade: 3, now: NOW, reviewId: REVIEW_ID })
    expect(log.dueAt).toBe('2026-11-28T00:00:00.000Z')
  })

  it('does not mutate the input card', () => {
    const card = makeReviewCard()
    const snapshot = structuredClone(card)
    reviewCard(scheduler, card, { grade: 1, now: NOW, reviewId: REVIEW_ID })
    expect(card).toEqual(snapshot)
  })
})

describe('createFsrsScheduler', () => {
  it('rejects a parameter vector of the wrong length', async () => {
    await expect(createFsrsScheduler({ ...TEST_CONFIG, fsrsParameters: [1, 2, 3] })).rejects.toThrow()
  })
})

describe('toLocalDateString', () => {
  it('uses the calendar day of the given time zone', () => {
    const lateEveningUtc = new Date('2026-11-30T22:30:00.000Z')
    expect(toLocalDateString(lateEveningUtc, 'UTC')).toBe('2026-11-30')
    expect(toLocalDateString(lateEveningUtc, 'Europe/Moscow')).toBe('2026-12-01')
  })

  it('rejects an unknown time zone', () => {
    expect(() => toLocalDateString(NOW, 'Mars/Olympus')).toThrow(RangeError)
  })
})

describe('createReviewLog', () => {
  it('logs the current card state without scheduling the card', () => {
    const card = makeReviewCard()
    expect(createReviewLog(card, { grade: 2, now: NOW, reviewId: REVIEW_ID })).toMatchObject({
      id: REVIEW_ID,
      rating: 2,
      state: STATE_REVIEW,
      stability: 7,
      difficulty: 5,
    })
  })
})

describe('previewDueTimes', () => {
  it('matches the due time a real review of each grade produces', async () => {
    const scheduler = await createFsrsScheduler(TEST_CONFIG)
    const card = makeReviewCard()
    const preview = previewDueTimes(scheduler, card, NOW)
    expect([...preview.keys()]).toEqual([1, 2, 3, 4])
    for (const grade of [1, 2, 3, 4] as const) {
      const { schedule } = reviewCard(scheduler, card, { grade, now: NOW, reviewId: REVIEW_ID })
      expect(preview.get(grade)?.toISOString()).toBe(schedule.dueAt)
    }
  })
})
