import type { Card } from '../types'
import { reviewCard, type CardSchedule, type FsrsScheduler } from '../../shared/fsrs'
import { submitReview as submitReviewApi } from '../api/cards'
import { addPendingReview } from './offline-store'
import type { ReviewRequest } from './review-request'
import { FLUSH_REVIEWS_SYNC_TAG } from './sync'

/** Carries a message for the user, unlike other failures of saving a review */
export class OfflineReviewUnavailableError extends Error {
  constructor() {
    super('Offline review is unavailable. Check the FSRS settings.')
    this.name = 'OfflineReviewUnavailableError'
  }
}

/** Sends the review to the server, which schedules the card; returns the card as saved. */
export function saveReviewOnline(card: Card, request: ReviewRequest): Promise<Card> {
  return submitReviewApi(card.id, request)
}

/**
 * Queues the review for upload and returns the schedule computed on this device.
 * It only updates this device: the server computes the schedule again on sync.
 */
export async function saveReviewOffline(card: Card, request: ReviewRequest, scheduler: FsrsScheduler | null): Promise<CardSchedule> {
  if (scheduler === null) throw new OfflineReviewUnavailableError()
  const { reviewId, reviewTime, rating, timeZone } = request
  const { schedule } = reviewCard(scheduler, card, { grade: rating, now: new Date(reviewTime), reviewId, timeZone })
  await addPendingReview({ id: reviewId, cardId: card.id, reviewedAt: reviewTime, rating, timeZone })
  return schedule
}

/** Asks the browser to upload queued reviews once it is online, where it supports that. */
export async function registerReviewUpload(): Promise<void> {
  if (!('serviceWorker' in navigator)) return
  const registration = await navigator.serviceWorker.ready
  if ('sync' in registration) {
    await (registration.sync as { register: (tag: string) => Promise<void> }).register(FLUSH_REVIEWS_SYNC_TAG)
  }
}
