import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { useCardsStore } from '../stores/cards'
import { useTagsStore } from '../stores/tags'
import type { Card } from '../types'
import { useBulkCardActions } from './useBulkCardActions'

vi.mock('../api/cards', () => ({
  deleteCard: vi.fn(),
  generateContent: vi.fn(),
  regenerateExample: vi.fn(),
  resetProgress: vi.fn(),
  updateCard: vi.fn(),
}))

import { deleteCard, generateContent, updateCard } from '../api/cards'

function makeCard(id: string, overrides: Partial<Card> = {}): Card {
  return {
    id, word: id, definition: '', examples: [], dictionary: { transcription: '', meanings: [] }, aiExample: '',
    audioUrl: null, deckId: 'deck', tags: [], categories: ['General'], classifiedAt: null, interval: 0,
    dueDate: '2026-06-01', createdAt: '2026-06-01', inReview: false, archived: false, stability: null,
    difficulty: null, state: 0, dueAt: null, lastReviewAt: null, reps: 0, lapses: 0, scheduledDays: 0,
    learningStep: 0, ...overrides,
  }
}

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
  })

  it('removes deleted cards and their tag counts', async () => {
    useCardsStore().setCards([makeCard('a', { tags: ['Money'] })])
    useTagsStore().setTags([{ name: 'Money', cardCount: 1 }])
    vi.mocked(deleteCard).mockResolvedValue()

    await useBulkCardActions(ref(new Set(['a']))).deleteSelected()

    expect(useCardsStore().cards).toEqual([])
    expect(useTagsStore().tags).toEqual([])
  })

  it('saves the generated cards and reports the ones that failed', async () => {
    useCardsStore().setCards([makeCard('a'), makeCard('b')])
    vi.mocked(generateContent)
      .mockResolvedValueOnce(makeCard('a', { aiExample: 'New example.' }))
      .mockRejectedValueOnce(new Error('503'))

    const actions = useBulkCardActions(ref(new Set(['a', 'b'])))
    await actions.generateAiData()

    expect(useCardsStore().getCardById('a')?.aiExample).toBe('New example.')
    expect(actions.bulkGenerateError.value).toBe('1 of 2 cards failed to generate. See console for details.')
    expect(useCardsStore().pendingGenerationIds.size).toBe(0)
  })
})
