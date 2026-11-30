import type { FsrsConfig, FsrsGrade } from '../../shared/fsrs'
import type { SettingsConfig } from '../types'

/** What the client sends for one review; the server computes the schedule from it. */
export interface ReviewRequest {
  reviewId: string
  rating: FsrsGrade
  reviewTime: string
  config: FsrsConfig
  timeZone: string
}

/** Extracts the scheduler settings as plain values. */
export function pickFsrsConfig(settings: SettingsConfig): FsrsConfig {
  return {
    fsrsTargetRetention: settings.fsrsTargetRetention,
    // Copy: the store array is a reactive proxy, which IndexedDB cannot store
    fsrsParameters: [...settings.fsrsParameters],
    maxIntervalDays: settings.maxIntervalDays,
    applyFuzzing: settings.applyFuzzing,
  }
}

/** Returns the device's IANA time zone, so the server writes due dates in the user's calendar. */
export function currentTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

/** Builds a review with a fresh id, so a re-sent copy of it is recognised by the server. */
export function createReviewRequest(grade: FsrsGrade, settings: SettingsConfig, now: Date): ReviewRequest {
  return {
    reviewId: crypto.randomUUID(),
    rating: grade,
    reviewTime: now.toISOString(),
    config: pickFsrsConfig(settings),
    timeZone: currentTimeZone(),
  }
}
