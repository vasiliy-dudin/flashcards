import type { FsrsGrade } from '../../shared/fsrs'

/** What the client sends for one review; the server schedules it with its stored settings. */
export interface ReviewRequest {
  reviewId: string
  rating: FsrsGrade
  reviewTime: string
  timeZone: string
}

/** Returns the device's IANA time zone, so the server writes due dates in the user's calendar. */
export function currentTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

/** Builds a review with a fresh id, so a re-sent copy of it is recognised by the server. */
export function createReviewRequest(grade: FsrsGrade, now: Date): ReviewRequest {
  return {
    reviewId: crypto.randomUUID(),
    rating: grade,
    reviewTime: now.toISOString(),
    timeZone: currentTimeZone(),
  }
}
