import { State } from 'ts-fsrs'
import type { Card, SettingsConfig } from '../types'
import { startOfNextLocalDay } from './localDay'
import { dueTime, isInLearningSteps, LEARN_AHEAD_MS, type ReviewSession } from './reviewSession'

type QueueConfig = Pick<SettingsConfig, 'retireCards' | 'maxIntervalDays' | 'limitNewCardsPerDay'>

function byDueTime(a: Card, b: Card): number {
  return dueTime(a) - dueTime(b)
}

function isRetired(card: Card, config: QueueConfig): boolean {
  return config.retireCards && card.scheduledDays >= config.maxIntervalDays
}

function remainingNewCards(config: QueueConfig, newCardsIntroducedToday: number): number {
  if (config.limitNewCardsPerDay === null) return Number.POSITIVE_INFINITY
  return Math.max(0, config.limitNewCardsPerDay - newCardsIntroducedToday)
}

/**
 * Builds today's review session: learning steps due within the look-ahead window,
 * then review cards due by the end of the local day (most overdue first), then new cards up to the daily limit.
 */
export function buildReviewQueue(
  cards: Card[],
  now: Date,
  config: QueueConfig,
  newCardsIntroducedToday: number,
): ReviewSession {
  const active = cards.filter(card => card.inReview && !card.archived)
  const endOfToday = startOfNextLocalDay(now).getTime()

  const learning = active
    .filter(card => isInLearningSteps(card) && dueTime(card) <= now.getTime() + LEARN_AHEAD_MS)
    .sort(byDueTime)
  const reviews = active
    .filter(card => card.state === State.Review && dueTime(card) < endOfToday && !isRetired(card, config))
    .sort(byDueTime)
  const newCards = active
    .filter(card => card.state === State.New && dueTime(card) < endOfToday)
    .sort(byDueTime)
    .slice(0, remainingNewCards(config, newCardsIntroducedToday))

  return { main: [...reviews, ...newCards], learning }
}
