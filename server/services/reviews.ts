import { randomUUID } from 'node:crypto'
import { and, countDistinct, eq, gte, max } from 'drizzle-orm'
import { Rating, State } from 'ts-fsrs'
import { db } from '../db/index.js'
import { cards, reviewLogs } from '../db/schema.js'
import {
  createFsrsScheduler,
  createNewCardSchedule,
  createResetLog,
  createReviewLog,
  reviewCard,
  type FsrsConfig,
  type FsrsScheduler,
  type ReviewInput,
} from '../../shared/fsrs.js'
import { isLegacyReviewEntry, isReviewRequest, type LegacyReviewEntry, type ReviewRequest } from './reviewValidation.js'

type CardRow = typeof cards.$inferSelect

export type ReviewStatus = 'applied' | 'duplicate' | 'stale' | 'card-not-found'
export type BulkReviewStatus = ReviewStatus | 'invalid' | 'error'

export interface ReviewResult {
  status: ReviewStatus
  card: CardRow | null
}

/** Thrown when the client's FSRS settings cannot build a scheduler; the request is invalid, not the server. */
export class InvalidReviewConfigError extends Error {}

const MS_PER_DAY = 86_400_000

// One user rarely changes settings, so caching the last scheduler avoids rebuilding it per review
let cachedScheduler: { key: string; scheduler: FsrsScheduler } | null = null

async function getScheduler(config: FsrsConfig): Promise<FsrsScheduler> {
  const key = JSON.stringify(config)
  if (cachedScheduler?.key === key) return cachedScheduler.scheduler
  try {
    const scheduler = await createFsrsScheduler(config)
    cachedScheduler = { key, scheduler }
    return scheduler
  } catch (err) {
    throw new InvalidReviewConfigError(`Invalid FSRS settings: ${err instanceof Error ? err.message : String(err)}`)
  }
}

function resolveReviewTime(reviewTime: string, now: Date): Date {
  // A device clock running ahead must not schedule the card from the future
  const time = new Date(reviewTime)
  return time > now ? now : time
}

// The latest logged event also covers a progress reset, after which the card has no lastReviewAt
function isOlderThanLastEvent(card: CardRow, latestLogTime: string | null, reviewTime: Date): boolean {
  const eventTimes = [card.lastReviewAt, latestLogTime].filter((time): time is string => time !== null)
  return eventTimes.some(time => reviewTime < new Date(time))
}

function recordReview(scheduler: FsrsScheduler, request: ReviewRequest, reviewTime: Date): ReviewResult {
  // IMMEDIATE takes the write lock before the duplicate check, so no other write can slip in between
  return db.transaction((tx): ReviewResult => {
    const existingLog = tx.select({ id: reviewLogs.id }).from(reviewLogs).where(eq(reviewLogs.id, request.reviewId)).get()
    const card = tx.select().from(cards).where(eq(cards.id, request.cardId)).get() ?? null
    if (existingLog) return { status: 'duplicate', card }
    if (!card) return { status: 'card-not-found', card: null }

    const input: ReviewInput = { grade: request.rating, now: reviewTime, reviewId: request.reviewId, timeZone: request.timeZone }
    const latestLog = tx.select({ time: max(reviewLogs.reviewTime) }).from(reviewLogs).where(eq(reviewLogs.cardId, card.id)).get()
    // An offline review older than the card's last event is kept for history but must not roll back newer progress
    if (isOlderThanLastEvent(card, latestLog?.time ?? null, reviewTime)) {
      tx.insert(reviewLogs).values(createReviewLog(card, input)).run()
      return { status: 'stale', card }
    }

    const outcome = reviewCard(scheduler, card, input)
    tx.insert(reviewLogs).values(outcome.log).run()
    const updated = tx.update(cards).set(outcome.schedule).where(eq(cards.id, card.id)).returning().get()
    return { status: 'applied', card: updated ?? card }
  }, { behavior: 'immediate' })
}

/** Schedules one review on the server and logs it atomically; a re-sent review id changes nothing. */
export async function applyReview(request: ReviewRequest, now: Date = new Date()): Promise<ReviewResult> {
  const scheduler = await getScheduler(request.config)
  return recordReview(scheduler, request, resolveReviewTime(request.reviewTime, now))
}

/** Counts cards answered for the first time (state New, real rating) at or after `since`, for the daily new-card limit. */
export function countNewCardsIntroducedSince(since: Date): number {
  const row = db.select({ count: countDistinct(reviewLogs.cardId) })
    .from(reviewLogs)
    .where(and(
      eq(reviewLogs.state, State.New),
      gte(reviewLogs.rating, Rating.Again),
      gte(reviewLogs.reviewTime, since.toISOString()),
    ))
    .get()
  return row?.count ?? 0
}

/** Makes a card New again and logs the reset with the state it had; returns null when the card does not exist. */
export function resetCardProgress(cardId: string, timeZone: string, now: Date = new Date()): CardRow | null {
  return db.transaction((tx): CardRow | null => {
    const card = tx.select().from(cards).where(eq(cards.id, cardId)).get()
    if (!card) return null
    tx.insert(reviewLogs).values(createResetLog(card, now, randomUUID())).run()
    return tx.update(cards).set(createNewCardSchedule(now, timeZone)).where(eq(cards.id, cardId)).returning().get() ?? null
  }, { behavior: 'immediate' })
}

// Same due-date rule as the FSRS state migration; legacy reviews carry no rating, so they are not logged
function applyLegacyReview(entry: LegacyReviewEntry, now: Date): ReviewStatus {
  const parsedDueAt = new Date(`${entry.dueDate.slice(0, 10)}T00:00:00.000Z`)
  const dueAt = Number.isNaN(parsedDueAt.getTime()) ? now : parsedDueAt
  const patch: Partial<typeof cards.$inferInsert> = {
    interval: entry.interval,
    dueDate: entry.dueDate,
    state: State.Review,
    scheduledDays: entry.interval,
    dueAt: dueAt.toISOString(),
    lastReviewAt: new Date(dueAt.getTime() - entry.interval * MS_PER_DAY).toISOString(),
  }
  // JSON-parsed objects omit absent optional keys, so 'in' tells absent from null
  if ('stability' in entry) patch.stability = entry.stability ?? null
  if ('difficulty' in entry) patch.difficulty = entry.difficulty ?? null
  const rows = db.update(cards).set(patch).where(eq(cards.id, entry.id)).returning().all()
  return rows.length > 0 ? 'applied' : 'card-not-found'
}

async function applyBulkEntry(entry: unknown, now: Date): Promise<BulkReviewStatus> {
  try {
    if (isReviewRequest(entry)) return (await applyReview(entry, now)).status
    if (isLegacyReviewEntry(entry)) return applyLegacyReview(entry, now)
    console.error('[reviews] Invalid bulk review entry:', JSON.stringify(entry))
    return 'invalid'
  } catch (err) {
    if (err instanceof InvalidReviewConfigError) {
      console.error('[reviews] Bulk review rejected:', err.message)
      return 'invalid'
    }
    console.error('[reviews] Failed to apply bulk review:', JSON.stringify(entry), err)
    return 'error'
  }
}

// Legacy entries predate every server-scheduled review, so they go first; the rest go in review order
function bulkSortKey(entry: unknown): number {
  return isReviewRequest(entry) ? Date.parse(entry.reviewTime) : Number.NEGATIVE_INFINITY
}

/** Applies queued offline reviews in time order; returns one status per entry, in input order. */
export async function applyBulkReviews(entries: unknown[], now: Date = new Date()): Promise<BulkReviewStatus[]> {
  const ordered = entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => bulkSortKey(a.entry) - bulkSortKey(b.entry))
  const statuses = new Array<BulkReviewStatus>(entries.length)
  for (const { entry, index } of ordered) {
    statuses[index] = await applyBulkEntry(entry, now)
  }
  return statuses
}
