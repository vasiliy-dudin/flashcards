import { describe, expect, it } from 'vitest'
import type { Card } from '../types'
import {
  completeReview,
  pickNextCard,
  removeFromSession,
  replaceInSession,
  sessionSize,
  staysInSession,
  type ReviewSession,
} from './reviewSession'

const STATE_NEW = 0
const STATE_LEARNING = 1
const STATE_REVIEW = 2
const STATE_RELEARNING = 3
const MINUTE = 60_000
const NOW = new Date('2026-11-30T10:00:00.000Z')

function inMinutes(minutes: number): string {
  return new Date(NOW.getTime() + minutes * MINUTE).toISOString()
}

function makeCard(id: string, overrides: Partial<Card> = {}): Card {
  return {
    id,
    word: id,
    definition: '',
    examples: [],
    dictionary: { transcription: '', meanings: [] },
    aiExample: '',
    audioUrl: null,
    deckId: 'd1',
    tags: [],
    categories: [],
    classifiedAt: null,
    interval: 0,
    dueDate: '2026-11-30',
    createdAt: '2026-11-30',
    inReview: true,
    archived: false,
    stability: null,
    difficulty: null,
    state: STATE_NEW,
    dueAt: NOW.toISOString(),
    lastReviewAt: null,
    reps: 0,
    lapses: 0,
    scheduledDays: 0,
    learningStep: 0,
    ...overrides,
  }
}

describe('staysInSession', () => {
  it('keeps learning and relearning cards due within the look-ahead window', () => {
    expect(staysInSession(makeCard('a', { state: STATE_LEARNING, dueAt: inMinutes(10) }), NOW)).toBe(true)
    expect(staysInSession(makeCard('b', { state: STATE_RELEARNING, dueAt: inMinutes(10) }), NOW)).toBe(true)
  })

  it('lets graduated cards and distant learning steps leave the session', () => {
    expect(staysInSession(makeCard('a', { state: STATE_REVIEW, dueAt: inMinutes(5) }), NOW)).toBe(false)
    expect(staysInSession(makeCard('b', { state: STATE_LEARNING, dueAt: inMinutes(6 * 60) }), NOW)).toBe(false)
  })
})

describe('completeReview and pickNextCard', () => {
  it('brings a card graded Again back after the remaining cards when its step is not due yet', () => {
    const [first, second] = [makeCard('first'), makeCard('second')]
    let session: ReviewSession = { main: [first, second], learning: [] }
    session = completeReview(session, { ...first, state: STATE_LEARNING, dueAt: inMinutes(1) }, NOW)
    expect(pickNextCard(session, NOW)?.id).toBe('second')
    session = completeReview(session, { ...second, state: STATE_REVIEW, dueAt: inMinutes(3 * 24 * 60) }, NOW)
    expect(pickNextCard(session, NOW)?.id).toBe('first')
  })

  it('shows a learning card before the main queue once its step is due', () => {
    const session: ReviewSession = {
      main: [makeCard('main')],
      learning: [makeCard('learning', { state: STATE_LEARNING, dueAt: inMinutes(1) })],
    }
    expect(pickNextCard(session, NOW)?.id).toBe('main')
    expect(pickNextCard(session, new Date(NOW.getTime() + 2 * MINUTE))?.id).toBe('learning')
  })

  it('orders waiting learning cards by due time', () => {
    let session: ReviewSession = { main: [makeCard('a'), makeCard('b')], learning: [] }
    session = completeReview(session, makeCard('a', { state: STATE_LEARNING, dueAt: inMinutes(10) }), NOW)
    session = completeReview(session, makeCard('b', { state: STATE_LEARNING, dueAt: inMinutes(1) }), NOW)
    expect(session.learning.map(card => card.id)).toEqual(['b', 'a'])
  })

  it('ends the session when no card is left', () => {
    const card = makeCard('only')
    const session = completeReview({ main: [card], learning: [] }, { ...card, state: STATE_REVIEW, dueAt: inMinutes(60 * 24) }, NOW)
    expect(pickNextCard(session, NOW)).toBeUndefined()
    expect(sessionSize(session)).toBe(0)
  })
})

describe('removeFromSession and replaceInSession', () => {
  it('removes a card from both lists', () => {
    const session: ReviewSession = { main: [makeCard('a')], learning: [makeCard('a', { state: STATE_LEARNING })] }
    expect(sessionSize(removeFromSession(session, 'a'))).toBe(0)
  })

  it('replaces an edited card wherever it is', () => {
    const session: ReviewSession = { main: [makeCard('a')], learning: [] }
    expect(replaceInSession(session, makeCard('a', { word: 'edited' })).main[0].word).toBe('edited')
  })
})
