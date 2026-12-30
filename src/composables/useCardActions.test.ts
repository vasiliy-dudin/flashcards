import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useCardsStore } from '../stores/cards'
import { useTagsStore } from '../stores/tags'
import type { Card } from '../types'
import { useCardActions } from './useCardActions'

vi.mock('../api/cards', () => ({
  deleteCard: vi.fn(),
  generateContent: vi.fn(),
  resetProgress: vi.fn(),
  updateCard: vi.fn(),
}))
vi.mock('../lib/toast', () => ({ showErrorToast: vi.fn() }))

import { deleteCard, generateContent, updateCard } from '../api/cards'
import { showErrorToast } from '../lib/toast'

function makeCard(overrides: Partial<Card> = {}): Card {
  return {
    id: 'a', word: 'get by', definition: '', examples: [], dictionary: { transcription: '', meanings: [] }, aiExample: '',
    audioUrl: null, deckId: 'deck', tags: ['Money'], categories: ['General'], classifiedAt: null, interval: 0,
    dueDate: '2026-06-01', createdAt: '2026-06-01', inReview: false, archived: false, stability: null,
    difficulty: null, state: 0, dueAt: null, lastReviewAt: null, reps: 0, lapses: 0, scheduledDays: 0,
    learningStep: 0, ...overrides,
  }
}

describe('useCardActions', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    useCardsStore().setCards([makeCard()])
    useTagsStore().setTags([{ name: 'Money', cardCount: 1 }])
  })

  it('saves the change and returns the saved card', async () => {
    const saved = makeCard({ archived: true })
    vi.mocked(updateCard).mockResolvedValue(saved)

    expect(await useCardActions(() => makeCard()).toggleArchive()).toEqual(saved)

    expect(updateCard).toHaveBeenCalledWith('a', { archived: true })
    expect(useCardsStore().getCardById('a')?.archived).toBe(true)
    expect(showErrorToast).not.toHaveBeenCalled()
  })

  it('tells the user when a change fails, and leaves the card as it was', async () => {
    vi.mocked(updateCard).mockRejectedValue(new Error('500'))

    const actions = useCardActions(() => makeCard({ inReview: true }))
    expect(await actions.toggleReview()).toBeNull()

    expect(showErrorToast).toHaveBeenCalledWith('“get by” could not be removed from review. Try again.')
    expect(useCardsStore().getCardById('a')?.inReview).toBe(false)
    expect(actions.isUpdating.value).toBe(false)
  })

  it('stops the progress indicator when AI data could not be generated', async () => {
    vi.mocked(generateContent).mockRejectedValue(new Error('503'))

    await useCardActions(() => makeCard()).generateContent()

    expect(showErrorToast).toHaveBeenCalledWith('“get by” could not be filled with AI data. Try again.')
    expect(useCardsStore().pendingGenerationIds.size).toBe(0)
  })

  it('removes a deleted card and its tag count', async () => {
    vi.mocked(deleteCard).mockResolvedValue()

    expect(await useCardActions(() => makeCard()).deleteCard()).toBe(true)

    expect(useCardsStore().cards).toEqual([])
    expect(useTagsStore().tags).toEqual([])
  })

  it('keeps the card and tells the user when deleting fails', async () => {
    vi.mocked(deleteCard).mockRejectedValue(new Error('500'))

    expect(await useCardActions(() => makeCard()).deleteCard()).toBe(false)

    expect(showErrorToast).toHaveBeenCalledWith('“get by” could not be deleted. Try again.')
    expect(useCardsStore().cards).toHaveLength(1)
  })
})
