import { DefaultScheduler, State } from 'ts-fsrs'

export type FsrsGrade = 1 | 2 | 3 | 4

/** Scheduler settings; names match the client SettingsConfig fields. */
export interface FsrsConfig {
  fsrsTargetRetention: number
  fsrsParameters: number[]
  maxIntervalDays: number
  applyFuzzing: boolean
}

/** Card fields owned by the scheduler; interval and dueDate mirror the FSRS state for the legacy UI. */
export interface CardSchedule {
  state: number
  dueAt: string | null
  lastReviewAt: string | null
  stability: number | null
  difficulty: number | null
  reps: number
  lapses: number
  scheduledDays: number
  learningStep: number
  interval: number
  dueDate: string
}

/** The card fields the scheduler reads: both the client Card and the server row satisfy it. */
export interface SchedulableCard extends CardSchedule {
  id: string
}

/** One review in ts-fsrs revlog shape: the card state before the review plus the rating. */
export interface ReviewLogEntry {
  id: string
  cardId: string
  rating: FsrsGrade
  reviewTime: string
  state: number
  stability: number | null
  difficulty: number | null
  dueAt: string | null
  lastReviewAt: string | null
  scheduledDays: number
  learningStep: number
}

export interface ReviewOutcome {
  schedule: CardSchedule
  log: ReviewLogEntry
}

const LEARNING_STEPS = ['1m', '10m'] as const
const RELEARNING_STEPS = ['10m'] as const

// Cards reviewed before FSRS have an interval but no memory state. Their last interval is the
// best stability estimate (it was scheduled for recall), and difficulty starts mid-scale.
const LEGACY_DEFAULT_DIFFICULTY = 5
const LEGACY_MIN_STABILITY_DAYS = 1

/** Creates an FSRS-6 scheduler with learning steps from the user's settings. */
export async function createFsrsScheduler(config: FsrsConfig) {
  return DefaultScheduler({
    version: 'FSRS-6',
    weights: config.fsrsParameters,
    desiredRetention: config.fsrsTargetRetention,
    maximumInterval: config.maxIntervalDays,
    enableFuzz: config.applyFuzzing,
    enableShortTerm: true,
    learningSteps: [...LEARNING_STEPS],
    relearningSteps: [...RELEARNING_STEPS],
  })
}

export type FsrsScheduler = Awaited<ReturnType<typeof createFsrsScheduler>>
type SchedulerCard = Parameters<FsrsScheduler['review']>[0]['card']
type ReviewedCard = ReturnType<FsrsScheduler['review']>['card']

/** Formats a date as YYYY-MM-DD in the local time zone. */
export function toLocalDateString(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** Returns the scheduler fields for a card that has never been reviewed. */
export function createNewCardSchedule(now: Date): CardSchedule {
  return {
    state: State.New,
    dueAt: now.toISOString(),
    lastReviewAt: null,
    stability: null,
    difficulty: null,
    reps: 0,
    lapses: 0,
    scheduledDays: 0,
    learningStep: 0,
    interval: 0,
    dueDate: toLocalDateString(now),
  }
}

function toScheduleStatus(state: State): 'new' | 'learning' | 'review' {
  if (state === State.New) return 'new'
  if (state === State.Review) return 'review'
  return 'learning'
}

// Same rule as the server-side FSRS state migration for cards without due_at
function resolveDueAt(card: SchedulableCard): Date {
  return new Date(card.dueAt ?? `${card.dueDate.slice(0, 10)}T00:00:00.000Z`)
}

function resolveMemoryState(card: SchedulableCard): { stability: number; difficulty: number } {
  if (card.state === State.New) return { stability: 0, difficulty: 0 }
  return {
    stability: card.stability ?? Math.max(card.scheduledDays, LEGACY_MIN_STABILITY_DAYS),
    difficulty: card.difficulty ?? LEGACY_DEFAULT_DIFFICULTY,
  }
}

function toSchedulerCard(card: SchedulableCard): SchedulerCard {
  const state = card.state as State
  return {
    cardId: card.id,
    ...resolveMemoryState(card),
    state,
    scheduleStatus: toScheduleStatus(state),
    dueAt: resolveDueAt(card),
    lastReviewAt: card.lastReviewAt ? new Date(card.lastReviewAt) : null,
    reps: card.reps,
    lapses: card.lapses,
    scheduledDays: card.scheduledDays,
    learningStep: card.learningStep,
  }
}

function toCardSchedule(next: ReviewedCard): CardSchedule {
  return {
    state: next.state,
    dueAt: next.dueAt.toISOString(),
    lastReviewAt: next.lastReviewAt?.toISOString() ?? null,
    stability: next.stability,
    difficulty: next.difficulty,
    reps: next.reps,
    lapses: next.lapses,
    scheduledDays: next.scheduledDays,
    learningStep: next.learningStep,
    interval: Math.round(next.scheduledDays),
    dueDate: toLocalDateString(next.dueAt),
  }
}

function toReviewLog(card: SchedulableCard, before: SchedulerCard, grade: FsrsGrade, now: Date, reviewId: string): ReviewLogEntry {
  const isNew = before.state === State.New
  return {
    id: reviewId,
    cardId: card.id,
    rating: grade,
    reviewTime: now.toISOString(),
    state: before.state,
    stability: isNew ? null : before.stability,
    difficulty: isNew ? null : before.difficulty,
    dueAt: before.dueAt.toISOString(),
    lastReviewAt: before.lastReviewAt?.toISOString() ?? null,
    scheduledDays: card.scheduledDays,
    learningStep: card.learningStep,
  }
}

/**
 * Applies a grade to a card and returns its new schedule plus the review log entry.
 * The card is not mutated; reviewId is generated by the client so a re-sent review is recognised.
 */
export function reviewCard(
  scheduler: FsrsScheduler,
  card: SchedulableCard,
  grade: FsrsGrade,
  now: Date,
  reviewId: string,
): ReviewOutcome {
  const before = toSchedulerCard(card)
  const result = scheduler.review({ card: before, grade, now })
  return {
    schedule: toCardSchedule(result.card),
    log: toReviewLog(card, before, grade, now, reviewId),
  }
}
