import { toLocalDateString } from '../../shared/fsrs'
import type { Card } from '../types'

export type CardDueStatus = 'overdue' | 'due' | 'future'

export const NOT_IN_REVIEW_LABEL = 'Not in review'

/** Classifies a card's due date relative to the local today. */
export function getCardDueStatus(dueDate: string): CardDueStatus {
  const today = toLocalDateString(new Date())
  if (dueDate < today) return 'overdue'
  if (dueDate === today) return 'due'
  return 'future'
}

/** Returns true when the card takes part in review scheduling: enrolled and not archived. */
export function isCardInReview(card: Pick<Card, 'inReview' | 'archived'>): boolean {
  return card.inReview && !card.archived
}
