import { computed, ref, shallowRef, type ComputedRef, type Ref } from 'vue'
import { State } from 'ts-fsrs'
import { createFsrsScheduler, previewDueTimes, type FsrsGrade, type FsrsScheduler } from '../../shared/fsrs'
import { createReviewRequest } from '../lib/review-request'
import { OfflineReviewUnavailableError, registerReviewUpload, saveReviewOffline, saveReviewOnline } from '../lib/save-review'
import { useCardsStore } from '../stores/cards'
import { useSettingsStore } from '../stores/settings'
import type { Card } from '../types'
import { buildReviewQueue } from '../utils/buildReviewQueue'
import { formatInterval } from '../utils/formatInterval'
import { completeReview, pickNextCard, removeFromSession, replaceInSession, sessionSize, type ReviewSession } from '../utils/reviewSession'
import { useOnline } from './useOnline'

const SAVE_FAILED_MESSAGE = 'Could not save your review. Please try again.'

interface UseReviewSession {
  currentCard: Ref<Card | undefined>
  isRevealed: Ref<boolean>
  reviewedCount: Ref<number>
  totalCount: ComputedRef<number>
  /** User-facing reason why the last review was not saved */
  saveError: Ref<string>
  /** When the card would return, by grade; filled once the answer is shown */
  intervalLabels: ComputedRef<ReadonlyMap<FsrsGrade, string>>
  start: () => Promise<void>
  submitReview: (grade: FsrsGrade) => Promise<void>
  dropCurrentCard: () => void
  applyCardUpdate: (updated: Card) => void
}

/** The review session of today's due cards: which card is shown, its answer and saving the grades. */
export function useReviewSession(): UseReviewSession {
  const cardsStore = useCardsStore()
  const settingsStore = useSettingsStore()
  const { isOnline } = useOnline()

  const session = ref<ReviewSession>({ main: [], learning: [] })
  const currentCard = ref<Card | undefined>(undefined)
  const isRevealed = ref(false)
  const reviewedCount = ref(0)
  const saveError = ref('')
  const scheduler = shallowRef<FsrsScheduler | null>(null)
  // Keeps a fast second key press or click from reviewing the same card twice
  let isSubmitting = false

  const totalCount = computed<number>(() => reviewedCount.value + sessionSize(session.value))
  const intervalLabels = computed<ReadonlyMap<FsrsGrade, string>>(() => {
    if (!isRevealed.value || !currentCard.value || !scheduler.value) return new Map()
    return previewIntervals(scheduler.value, currentCard.value)
  })

  async function start(): Promise<void> {
    const now = new Date()
    session.value = buildReviewQueue(cardsStore.cards, now, settingsStore.settings, cardsStore.newCardsIntroducedToday(now))
    showNextCard()
    try {
      scheduler.value = await createFsrsScheduler(settingsStore.settings)
    } catch (err) {
      // Online reviews are scheduled by the server; only offline reviews need this, and they report it themselves
      console.error('[useReviewSession] Failed to create FSRS scheduler:', err)
    }
  }

  function showNextCard(): void {
    currentCard.value = pickNextCard(session.value, new Date())
    isRevealed.value = false
  }

  async function submitReview(grade: FsrsGrade): Promise<void> {
    const card = currentCard.value
    if (!card || isSubmitting) return
    isSubmitting = true
    saveError.value = ''
    const saved = await saveReview(card, grade)
    isSubmitting = false
    if (saved !== null) advance(card, saved)
  }

  /** Returns what the review changed on the card, or null after reporting that it could not be saved. */
  async function saveReview(card: Card, grade: FsrsGrade): Promise<Partial<Card> | null> {
    const request = createReviewRequest(grade, new Date())
    try {
      return isOnline.value ? await saveReviewOnline(card, request) : await saveReviewOffline(card, request, scheduler.value)
    } catch (err) {
      saveError.value = err instanceof OfflineReviewUnavailableError ? err.message : SAVE_FAILED_MESSAGE
      console.error('[useReviewSession] Failed to save review:', card.id, err)
      return null
    }
  }

  function advance(card: Card, saved: Partial<Card>): void {
    cardsStore.updateCard(card.id, saved)
    if (card.state === State.New) cardsStore.recordNewCardIntroduced(new Date())
    session.value = completeReview(session.value, { ...card, ...saved }, new Date())
    reviewedCount.value += 1
    showNextCard()
    if (isOnline.value) return
    // The review is already queued; a failed registration only delays its upload until the next visit to Review
    registerReviewUpload().catch((err: unknown) => {
      console.error('[useReviewSession] Background sync registration failed:', err)
    })
  }

  function dropCurrentCard(): void {
    if (!currentCard.value) return
    session.value = removeFromSession(session.value, currentCard.value.id)
    showNextCard()
  }

  // AI data arrives seconds later, possibly after the user graded the card and moved on, so only the
  // card it belongs to is replaced; the revealed side stays open to show the new data.
  function applyCardUpdate(updated: Card): void {
    const isCurrent = updated.id === currentCard.value?.id
    if (isCurrent && (updated.archived || !updated.inReview)) {
      dropCurrentCard()
      return
    }
    session.value = replaceInSession(session.value, updated)
    if (isCurrent) currentCard.value = updated
  }

  return {
    currentCard, isRevealed, reviewedCount, totalCount, saveError, intervalLabels,
    start, submitReview, dropCurrentCard, applyCardUpdate,
  }
}

function previewIntervals(scheduler: FsrsScheduler, card: Card): ReadonlyMap<FsrsGrade, string> {
  const labels = new Map<FsrsGrade, string>()
  const now = new Date()
  try {
    for (const [grade, dueAt] of previewDueTimes(scheduler, card, now)) {
      labels.set(grade, formatInterval(dueAt.getTime() - now.getTime()))
    }
  } catch (err) {
    // Hints are optional: without them the buttons still work
    console.error('[useReviewSession] Failed to preview intervals:', card.id, err)
  }
  return labels
}
