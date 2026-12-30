import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { useCardsStore } from '../stores/cards'
import { useDecksStore } from '../stores/decks'
import { useTagsStore } from '../stores/tags'
import type { Card, Deck } from '../types'
import { useBulkCardActions } from './useBulkCardActions'

vi.mock('../api/cards', () => ({
  deleteCard: vi.fn(),
  generateContent: vi.fn(),
  regenerateExample: vi.fn(),
  resetProgress: vi.fn(),
  updateCard: vi.fn(),
}))

vi.mock('../lib/toast', () => ({ showSuccessToast: vi.fn() }))

import { showSuccessToast } from '../lib/toast'
import { deleteCard, generateContent, resetProgress, updateCard } from '../api/cards'

function makeCard(id: string, overrides: Partial<Card> = {}): Card {
  return {
    id, word: id, definition: '', examples: [], dictionary: { transcription: '', meanings: [] }, aiExample: '',
    audioUrl: null, deckId: 'deck', tags: [], categories: ['General'], classifiedAt: null, interval: 0,
    dueDate: '2026-06-01', createdAt: '2026-06-01', inReview: false, archived: false, stability: null,
    difficulty: null, state: 0, dueAt: null, lastReviewAt: null, reps: 0, lapses: 0, scheduledDays: 0,
    learningStep: 0, ...overrides,
  }
}

const TRAVEL_DECK: Deck = { id: 'new', name: 'Travel', parentId: null, createdAt: '2026-06-01' }

describe('useBulkCardActions', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  it('updates the selected cards and clears the selection', async () => {
    useCardsStore().setCards([makeCard('a'), makeCard('b')])
    const selectedIds = ref(new Set(['a', 'b']))
    vi.mocked(updateCard).mockResolvedValue(makeCard('a', { inReview: true }))

    await useBulkCardActions(selectedIds).sendToReview()

    expect(updateCard).toHaveBeenCalledTimes(2)
    expect(useCardsStore().cards.every(card => card.inReview)).toBe(true)
    expect(selectedIds.value.size).toBe(0)
  })

  it('keeps the selection when the action fails', async () => {
    useCardsStore().setCards([makeCard('a')])
    const selectedIds = ref(new Set(['a']))
    vi.mocked(updateCard).mockRejectedValue(new Error('offline'))

    const actions = useBulkCardActions(selectedIds)
    await actions.removeFromReview()

    expect(selectedIds.value.has('a')).toBe(true)
    expect(actions.isBulkLoading.value).toBe(false)
    expect(actions.bulkError.value).toBe('1 of 1 card could not be removed from review. Try again.')
  })

  it('moves the cards to the deck, says how many moved and keeps the failed ones selected', async () => {
    useDecksStore().setDecks([TRAVEL_DECK])
    useCardsStore().setCards([makeCard('a', { deckId: '' }), makeCard('b')])
    vi.mocked(updateCard).mockResolvedValueOnce(makeCard('a')).mockRejectedValueOnce(new Error('500'))
    const selectedIds = ref(new Set(['a', 'b']))

    const actions = useBulkCardActions(selectedIds)
    await actions.moveToDeck('new')

    expect(updateCard).toHaveBeenCalledWith('a', { deckId: 'new' })
    expect(useCardsStore().cards.map(card => card.deckId)).toEqual(['new', 'deck'])
    expect([...selectedIds.value]).toEqual(['b'])
    expect(showSuccessToast).toHaveBeenCalledWith('1 card moved to Travel')
    expect(actions.bulkError.value).toBe('1 of 2 cards could not be moved. Try again.')
  })

  it('shows no success message when no card was moved', async () => {
    useDecksStore().setDecks([TRAVEL_DECK])
    useCardsStore().setCards([makeCard('a')])
    vi.mocked(updateCard).mockRejectedValue(new Error('offline'))

    await useBulkCardActions(ref(new Set(['a']))).moveToDeck('new')

    expect(showSuccessToast).not.toHaveBeenCalled()
  })

  it('removes deleted cards and their tag counts', async () => {
    useCardsStore().setCards([makeCard('a', { tags: ['Money'] })])
    useTagsStore().setTags([{ name: 'Money', cardCount: 1 }])
    vi.mocked(deleteCard).mockResolvedValue()

    await useBulkCardActions(ref(new Set(['a']))).deleteSelected()

    expect(useCardsStore().cards).toEqual([])
    expect(useTagsStore().tags).toEqual([])
  })

  it('removes the deleted cards when others fail, and keeps the failed ones selected', async () => {
    useCardsStore().setCards([makeCard('a', { tags: ['Money'] }), makeCard('b', { tags: ['Money'] })])
    useTagsStore().setTags([{ name: 'Money', cardCount: 2 }])
    vi.mocked(deleteCard).mockResolvedValueOnce().mockRejectedValueOnce(new Error('500'))
    const selectedIds = ref(new Set(['a', 'b']))

    const actions = useBulkCardActions(selectedIds)
    await actions.deleteSelected()

    expect(useCardsStore().cards.map(card => card.id)).toEqual(['b'])
    expect(useTagsStore().tags).toEqual([{ name: 'Money', cardCount: 1 }])
    expect([...selectedIds.value]).toEqual(['b'])
    expect(actions.bulkError.value).toBe('1 of 2 cards could not be deleted. Try again.')
  })

  it('clears the error when the next action succeeds', async () => {
    useCardsStore().setCards([makeCard('a')])
    vi.mocked(resetProgress).mockRejectedValueOnce(new Error('500')).mockResolvedValueOnce(makeCard('a'))

    const actions = useBulkCardActions(ref(new Set(['a'])))
    await actions.resetProgress()
    expect(actions.bulkError.value).toBe('1 of 1 card could not be reset. Try again.')
    await actions.resetProgress()

    expect(actions.bulkError.value).toBe('')
  })

  it('does not select a failed card again after the user dropped the selection', async () => {
    useCardsStore().setCards([makeCard('a')])
    const selectedIds = ref(new Set(['a']))
    vi.mocked(deleteCard).mockRejectedValue(new Error('500'))

    const pending = useBulkCardActions(selectedIds).deleteSelected()
    selectedIds.value = new Set()
    await pending

    expect(selectedIds.value.size).toBe(0)
  })

  it('saves the generated cards and reports the ones that failed', async () => {
    useCardsStore().setCards([makeCard('a'), makeCard('b')])
    vi.mocked(generateContent)
      .mockResolvedValueOnce(makeCard('a', { aiExample: 'New example.' }))
      .mockRejectedValueOnce(new Error('503'))

    const actions = useBulkCardActions(ref(new Set(['a', 'b'])))
    await actions.generateAiData()

    expect(useCardsStore().getCardById('a')?.aiExample).toBe('New example.')
    expect(actions.bulkError.value).toBe('1 of 2 cards could not be filled with AI data. Try again.')
    expect(useCardsStore().pendingGenerationIds.size).toBe(0)
  })
})
