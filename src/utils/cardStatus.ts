import { toLocalDateString } from '../../shared/fsrs'
import type { Card } from '../types'

export type CardDueStatus = 'overdue' | 'due' | 'future'

const MS_PER_DAY = 24 * 60 * 60 * 1000

export const NOT_IN_REVIEW_LABEL = 'Not in review'

/** Classifies a card's due date relative to the local today. */
export function getCardDueStatus(dueDate: string): CardDueStatus {
  const today = toLocalDateString(new Date())
  if (dueDate < today) return 'overdue'
  if (dueDate === today) return 'due'
  return 'future'
}

/** Returns how many days ago the card was due, counted from the local today. */
export function getDaysOverdue(dueDate: string): number {
  // Both are plain dates, so UTC parsing gives whole days without daylight-saving shifts
  const today = Date.parse(toLocalDateString(new Date()))
  return Math.max(0, Math.round((today - Date.parse(dueDate.slice(0, 10))) / MS_PER_DAY))
}

/** Returns true when the card takes part in review scheduling: enrolled and not archived. */
export function isCardInReview(card: Pick<Card, 'inReview' | 'archived'>): boolean {
  return card.inReview && !card.archived
}
