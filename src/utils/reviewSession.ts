import { State } from 'ts-fsrs'
import type { Card } from '../types'

// Anki's default learn-ahead limit. Learning steps are at most 10 minutes, so every step stays in the session.
export const LEARN_AHEAD_MS = 20 * 60_000

/** Cards left in a review session: the queue built at start, plus cards waiting for their next learning step. */
export interface ReviewSession {
  main: Card[]
  /** Sorted by due time */
  learning: Card[]
}

/** Returns when the card is due, in ms; cards created before dueAt existed use the server's legacy rule. */
export function dueTime(card: Card): number {
  return Date.parse(card.dueAt ?? `${card.dueDate.slice(0, 10)}T00:00:00.000Z`)
}

/** Returns true for cards in a learning or relearning step. */
export function isInLearningSteps(card: Card): boolean {
  return card.state === State.Learning || card.state === State.Relearning
}

/** Returns true when a just-reviewed card must come back later in this session. */
export function staysInSession(card: Card, now: Date): boolean {
  return isInLearningSteps(card) && dueTime(card) - now.getTime() <= LEARN_AHEAD_MS
}

/** Picks the card to show: a due learning card first, then the main queue, then learning cards ahead of time. */
export function pickNextCard(session: ReviewSession, now: Date): Card | undefined {
  const nextLearning = session.learning[0]
  if (nextLearning && dueTime(nextLearning) <= now.getTime()) return nextLearning
  return session.main[0] ?? nextLearning
}

/** Removes a card from the session, e.g. after it was deleted or archived. */
export function removeFromSession(session: ReviewSession, cardId: string): ReviewSession {
  return {
    main: session.main.filter(card => card.id !== cardId),
    learning: session.learning.filter(card => card.id !== cardId),
  }
}

/** Puts an edited card in place of its old version. */
export function replaceInSession(session: ReviewSession, updated: Card): ReviewSession {
  const replace = (card: Card): Card => (card.id === updated.id ? updated : card)
  return { main: session.main.map(replace), learning: session.learning.map(replace) }
}

/** Records a review: the card leaves the session or comes back at its next learning step. */
export function completeReview(session: ReviewSession, reviewed: Card, now: Date): ReviewSession {
  const rest = removeFromSession(session, reviewed.id)
  if (!staysInSession(reviewed, now)) return rest
  const learning = [...rest.learning, reviewed].sort((a, b) => dueTime(a) - dueTime(b))
  return { main: rest.main, learning }
}

/** Returns how many cards are still to be answered in the session. */
export function sessionSize(session: ReviewSession): number {
  return session.main.length + session.learning.length
}
