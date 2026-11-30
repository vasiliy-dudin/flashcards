import { deletePendingReviews, loadPendingReviews, type PendingReview } from './offline-store'

const BULK_REVIEW_URL = '/api/cards/bulk-review'

// The server has finished with these reviews. 'invalid' and 'error' stay queued so no review is ever dropped.
const SETTLED_STATUSES: ReadonlySet<string> = new Set(['applied', 'duplicate', 'stale', 'card-not-found'])

function toBulkEntry(review: PendingReview): Record<string, unknown> {
  if ('rating' in review) {
    return {
      reviewId: review.id,
      cardId: review.cardId,
      rating: review.rating,
      reviewTime: review.reviewedAt,
      config: review.config,
      timeZone: review.timeZone,
    }
  }
  const entry: Record<string, unknown> = { id: review.cardId, interval: review.interval, dueDate: review.dueDate }
  // The server tells an absent stability from null, so absent keys must stay absent
  if (review.stability !== undefined) entry.stability = review.stability
  if (review.difficulty !== undefined) entry.difficulty = review.difficulty
  return entry
}

function readStatuses(body: unknown, expectedCount: number): string[] | null {
  if (typeof body !== 'object' || body === null) return null
  const statuses = (body as Record<string, unknown>).statuses
  if (!Array.isArray(statuses) || statuses.length !== expectedCount) return null
  return statuses.every(status => typeof status === 'string') ? statuses : null
}

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json()
  } catch {
    // A non-JSON body (proxy error page, network cut) means no status is known; the caller keeps every review
    return null
  }
}

/** Sends queued offline reviews to the server and removes the settled ones; returns how many stay queued. */
export async function flushPendingReviews(): Promise<number> {
  const pending = await loadPendingReviews()
  if (pending.length === 0) return 0

  const res = await fetch(BULK_REVIEW_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reviews: pending.map(toBulkEntry) }),
  })
  const statuses = readStatuses(await readJson(res), pending.length)
  if (!statuses) throw new Error(`bulk-review failed: ${res.status}`)

  const settled = pending.filter((_, index) => SETTLED_STATUSES.has(statuses[index]))
  await deletePendingReviews(settled.map(review => review.id))

  const kept = pending
    .map((review, index) => ({ id: review.id, cardId: review.cardId, status: statuses[index] }))
    .filter(entry => !SETTLED_STATUSES.has(entry.status))
  if (kept.length > 0) console.error('[review-flush] Reviews kept in the offline queue:', kept)
  return kept.length
}
