import type { FsrsConfig, FsrsGrade } from '../../shared/fsrs.js'

const MIN_GRADE = 1
const MAX_GRADE = 4

/** A review sent by the client: only the rating and time, the server computes the schedule. */
export interface ReviewRequest {
  reviewId: string
  cardId: string
  rating: FsrsGrade
  reviewTime: string
  config: FsrsConfig
  timeZone: string
}

/** Offline review queued by app versions before server-side scheduling; it carries a precomputed schedule. */
export interface LegacyReviewEntry {
  id: string
  interval: number
  dueDate: string
  stability?: number | null
  difficulty?: number | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isGrade(value: unknown): value is FsrsGrade {
  return Number.isInteger(value) && (value as number) >= MIN_GRADE && (value as number) <= MAX_GRADE
}

function isIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
}

/** Returns true when the value is an IANA time zone name the runtime knows. */
export function isTimeZone(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: value })
    return true
  } catch {
    // Intl throws RangeError for unknown zones; that is exactly the invalid case
    return false
  }
}

/** Returns true when the value has the shape of FSRS scheduler settings; ts-fsrs validates the weights themselves. */
export function isFsrsConfig(value: unknown): value is FsrsConfig {
  if (!isRecord(value)) return false
  return isFiniteNumber(value.fsrsTargetRetention)
    && Array.isArray(value.fsrsParameters)
    && value.fsrsParameters.every(isFiniteNumber)
    && isFiniteNumber(value.maxIntervalDays)
    && typeof value.applyFuzzing === 'boolean'
}

/** Returns true when the value is a well-formed review request. */
export function isReviewRequest(value: unknown): value is ReviewRequest {
  if (!isRecord(value)) return false
  return typeof value.reviewId === 'string' && value.reviewId.length > 0
    && typeof value.cardId === 'string'
    && isGrade(value.rating)
    && isIsoTimestamp(value.reviewTime)
    && isFsrsConfig(value.config)
    && isTimeZone(value.timeZone)
}

/** Returns true when the value is a review in the pre-server-scheduling offline format. */
export function isLegacyReviewEntry(value: unknown): value is LegacyReviewEntry {
  if (!isRecord(value)) return false
  return typeof value.id === 'string' && isFiniteNumber(value.interval) && typeof value.dueDate === 'string'
}
