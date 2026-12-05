import { describe, expect, it } from 'vitest'
import { buildReviewQueue } from './buildReviewQueue'
import type { Card, SettingsConfig } from '../types'

const STATE_NEW = 0
const STATE_LEARNING = 1
const STATE_REVIEW = 2
const MINUTE = 60_000
const HOUR = 60 * MINUTE

// Local time: the queue works with the user's calendar day, whatever the test machine's zone
const NOW = new Date(2026, 3, 8, 10, 0)

function at(offsetMs: number): string {
  return new Date(NOW.getTime() + offsetMs).toISOString()
}

function localTime(day: number, hour: number): string {
  return new Date(2026, 3, day, hour, 0).toISOString()
}

function makeCard(overrides: Partial<Card> & { id: string }): Card {
  return {
    word: 'test',
    definition: 'test def',
    examples: [],
    dictionary: { transcription: '', meanings: [] },
    aiExample: '',
    audioUrl: null,
    deckId: 'd1',
    tags: [],
    categories: [],
    classifiedAt: null,
    interval: 10,
    dueDate: '2026-04-08',
    createdAt: '2026-01-01',
    inReview: true,
    archived: false,
    stability: 10,
    difficulty: 5,
    state: STATE_REVIEW,
    dueAt: at(-HOUR),
    lastReviewAt: null,
    reps: 1,
    lapses: 0,
    scheduledDays: 10,
    learningStep: 0,
    ...overrides,
  }
}

type QueueConfig = Pick<SettingsConfig, 'retireCards' | 'maxIntervalDays' | 'limitNewCardsPerDay'>

const BASE_CONFIG: QueueConfig = {
  retireCards: false,
  maxIntervalDays: 365,
  limitNewCardsPerDay: null,
}

function mainIds(cards: Card[], config: QueueConfig = BASE_CONFIG, introducedToday = 0): string[] {
  return buildReviewQueue(cards, NOW, config, introducedToday).main.map(card => card.id)
}

describe('buildReviewQueue', () => {
  it('includes review cards due by the end of the local day', () => {
    const cards = [
      makeCard({ id: 'yesterday', dueAt: localTime(7, 9) }),
      makeCard({ id: 'tonight', dueAt: localTime(8, 23) }),
      makeCard({ id: 'tomorrow', dueAt: localTime(9, 0) }),
    ]
    expect(mainIds(cards)).toEqual(['yesterday', 'tonight'])
  })

  it('puts the most overdue review cards first and new cards after reviews', () => {
    const cards = [
      makeCard({ id: 'new', state: STATE_NEW, dueAt: localTime(1, 12) }),
      makeCard({ id: 'recent', dueAt: at(-HOUR) }),
      makeCard({ id: 'old', dueAt: localTime(2, 12) }),
    ]
    expect(mainIds(cards)).toEqual(['old', 'recent', 'new'])
  })

  it('keeps learning steps due soon in the learning list and leaves later steps out', () => {
    const cards = [
      makeCard({ id: 'step-soon', state: STATE_LEARNING, dueAt: at(5 * MINUTE) }),
      makeCard({ id: 'step-later', state: STATE_LEARNING, dueAt: at(2 * HOUR) }),
    ]
    const session = buildReviewQueue(cards, NOW, BASE_CONFIG, 0)
    expect(session.learning.map(card => card.id)).toEqual(['step-soon'])
    expect(session.main).toEqual([])
  })

  it('limits new cards by what is left of the daily limit', () => {
    const cards = Array.from({ length: 5 }, (_, i) => makeCard({ id: `new${i}`, state: STATE_NEW, dueAt: at(-(5 - i) * MINUTE) }))
    const config = { ...BASE_CONFIG, limitNewCardsPerDay: 5 }
    expect(mainIds(cards, config, 3)).toEqual(['new0', 'new1'])
    expect(mainIds(cards, config, 7)).toEqual([])
  })

  it('does not limit review cards by the new-card limit', () => {
    const cards = [makeCard({ id: 'review' }), makeCard({ id: 'new', state: STATE_NEW })]
    expect(mainIds(cards, { ...BASE_CONFIG, limitNewCardsPerDay: 0 })).toEqual(['review'])
  })

  it('allows unlimited new cards when the limit is null', () => {
    const cards = Array.from({ length: 10 }, (_, i) => makeCard({ id: `new${i}`, state: STATE_NEW }))
    expect(mainIds(cards, BASE_CONFIG, 100)).toHaveLength(10)
  })

  it('retires review cards that reached the maximum interval only when retireCards is on', () => {
    const cards = [makeCard({ id: 'active', scheduledDays: 100 }), makeCard({ id: 'retired', scheduledDays: 365 })]
    expect(mainIds(cards, { ...BASE_CONFIG, retireCards: true })).toEqual(['active'])
    expect(mainIds(cards, { ...BASE_CONFIG, retireCards: false }).sort()).toEqual(['active', 'retired'])
  })

  it('excludes cards not in review and archived cards', () => {
    const cards = [
      makeCard({ id: 'enrolled' }),
      makeCard({ id: 'not-enrolled', inReview: false }),
      makeCard({ id: 'archived', archived: true }),
    ]
    expect(mainIds(cards)).toEqual(['enrolled'])
  })

  it('falls back to the legacy due date when dueAt is missing', () => {
    const cards = [
      makeCard({ id: 'legacy-due', dueAt: null, dueDate: '2026-04-01' }),
      makeCard({ id: 'legacy-future', dueAt: null, dueDate: '2026-04-20' }),
    ]
    expect(mainIds(cards)).toEqual(['legacy-due'])
  })
})
