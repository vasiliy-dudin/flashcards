import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { State } from 'ts-fsrs'
import { useCardsStore } from '../stores/cards'
import type { Card } from '../types'
import { useReviewSession } from './useReviewSession'

const isOnline = ref(true)
vi.mock('./useOnline', () => ({ useOnline: () => ({ isOnline }) }))
vi.mock('../api/cards', () => ({ submitReview: vi.fn() }))
vi.mock('../lib/offline-store', () => ({ addPendingReview: vi.fn() }))
vi.mock('../lib/sync', () => ({ FLUSH_REVIEWS_SYNC_TAG: 'flush' }))

import { submitReview as submitReviewApi } from '../api/cards'
import { addPendingReview } from '../lib/offline-store'

const LONG_AGO = '2026-01-10T00:00:00.000Z'
const FAR_AHEAD = '2099-01-01T00:00:00.000Z'

function makeCard(id: string, overrides: Partial<Card> = {}): Card {
  return {
    id, word: id, definition: '', examples: [], dictionary: { transcription: '', meanings: [] }, aiExample: '',
    audioUrl: null, deckId: 'deck', tags: [], categories: ['General'], classifiedAt: null, interval: 5,
    dueDate: LONG_AGO, createdAt: '2026-01-01', inReview: true, archived: false, stability: 5,
    difficulty: 5, state: State.Review, dueAt: LONG_AGO, lastReviewAt: '2026-01-05T00:00:00.000Z', reps: 2,
    lapses: 0, scheduledDays: 5, learningStep: 0, ...overrides,
  }
}

async function startWith(...cards: Card[]): Promise<ReturnType<typeof useReviewSession>> {
  useCardsStore().setCards(cards)
  const review = useReviewSession()
  await review.start()
  return review
}

describe('useReviewSession', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    isOnline.value = true
  })

  it('saves the grade and shows the next card with its answer hidden', async () => {
    const review = await startWith(makeCard('a'), makeCard('b'))
    const first = review.currentCard.value
    vi.mocked(submitReviewApi).mockImplementation(async id => makeCard(id, { dueAt: FAR_AHEAD }))
    review.isRevealed.value = true

    await review.submitReview(3)

    expect(submitReviewApi).toHaveBeenCalledWith(first?.id, expect.objectContaining({ rating: 3 }))
    expect(review.currentCard.value?.id).not.toBe(first?.id)
    expect(review.isRevealed.value).toBe(false)
    expect([review.reviewedCount.value, review.totalCount.value]).toEqual([1, 2])
  })

  it('stays on the card and explains when the review could not be saved', async () => {
    const review = await startWith(makeCard('a'))
    vi.mocked(submitReviewApi).mockRejectedValue(new Error('500'))

    await review.submitReview(3)

    expect(review.currentCard.value?.id).toBe('a')
    expect(review.reviewedCount.value).toBe(0)
    expect(review.saveError.value).toBe('Could not save your review. Please try again.')
  })

  it('ignores a second grade while the first is being saved', async () => {
    const review = await startWith(makeCard('a'))
    vi.mocked(submitReviewApi).mockResolvedValue(makeCard('a', { dueAt: FAR_AHEAD }))

    await Promise.all([review.submitReview(3), review.submitReview(4)])

    expect(submitReviewApi).toHaveBeenCalledTimes(1)
  })

  it('offline queues the review and keeps data that reached the store meanwhile', async () => {
    const review = await startWith(makeCard('a'))
    useCardsStore().updateCard('a', { aiExample: 'Arrived later.' })
    isOnline.value = false

    await review.submitReview(3)

    expect(addPendingReview).toHaveBeenCalledWith(expect.objectContaining({ cardId: 'a', rating: 3 }))
    expect(useCardsStore().getCardById('a')).toMatchObject({ aiExample: 'Arrived later.', reps: 3 })
    expect(review.currentCard.value).toBeUndefined()
  })

  it('drops the current card once it is archived, and only updates it otherwise', async () => {
    const review = await startWith(makeCard('a'))

    review.applyCardUpdate(makeCard('a', { aiExample: 'New.' }))
    expect(review.currentCard.value?.aiExample).toBe('New.')
    review.applyCardUpdate(makeCard('a', { archived: true }))
    expect(review.currentCard.value).toBeUndefined()
  })
})
