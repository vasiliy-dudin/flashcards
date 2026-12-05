import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useCardsStore } from '../stores/cards'
import { useTagsStore } from '../stores/tags'
import type { Card } from '../types'
import { classifyCard } from './card-classification'

vi.mock('../api/cards', () => ({ classifyCards: vi.fn() }))

import { classifyCards } from '../api/cards'

const CARD: Card = {
  id: 'card-1', word: 'loaded', definition: 'богатый', examples: [],
  dictionary: { transcription: '', meanings: [] }, aiExample: '', audioUrl: null, deckId: 'deck-1',
  tags: ['Money'], categories: ['General'], classifiedAt: null, interval: 0, dueDate: '2026-06-01',
  createdAt: '2026-05-30', inReview: false, archived: false, stability: null, difficulty: null, state: 0,
  dueAt: null, lastReviewAt: null, reps: 0, lapses: 0, scheduledDays: 0, learningStep: 0,
}
const CLASSIFIED: Card = { ...CARD, categories: ['Informal'], tags: ['Money', 'People'], classifiedAt: '2026-06-01T10:00:00.000Z' }

describe('classifyCard', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useCardsStore().setCards([CARD])
    useTagsStore().setTags([{ name: 'Money', cardCount: 1 }])
    vi.mocked(classifyCards).mockReset()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  it('updates the card and the tag counts', async () => {
    vi.mocked(classifyCards).mockResolvedValue({ cards: [CLASSIFIED], failedIds: [] })

    await classifyCard(CARD.id, true)

    expect(classifyCards).toHaveBeenCalledWith([CARD.id], true)
    expect(useCardsStore().getCardById(CARD.id)).toMatchObject({
      categories: ['Informal'], tags: ['Money', 'People'], classifiedAt: CLASSIFIED.classifiedAt,
    })
    expect(useTagsStore().tags).toEqual([{ name: 'Money', cardCount: 1 }, { name: 'People', cardCount: 1 }])
    expect(useCardsStore().classificationErrors.has(CARD.id)).toBe(false)
  })

  it('shows progress while the request runs', async () => {
    let finish: (value: { cards: Card[]; failedIds: string[] }) => void = () => undefined
    vi.mocked(classifyCards).mockReturnValue(new Promise(resolve => { finish = resolve }))

    const pending = classifyCard(CARD.id, false)
    expect(useCardsStore().pendingClassificationIds.has(CARD.id)).toBe(true)
    finish({ cards: [CLASSIFIED], failedIds: [] })
    await pending

    expect(useCardsStore().pendingClassificationIds.has(CARD.id)).toBe(false)
  })

  it('keeps the server reason on the card when AI failed', async () => {
    vi.mocked(classifyCards).mockResolvedValue({
      cards: [], failedIds: [CARD.id], error: 'The daily AI limit is reached. Try again tomorrow.',
    })

    await classifyCard(CARD.id, false)

    expect(useCardsStore().classificationErrors.get(CARD.id)).toBe('The daily AI limit is reached. Try again tomorrow.')
    expect(useCardsStore().getCardById(CARD.id)?.classifiedAt).toBeNull()
  })

  it('keeps a general reason on the card when the request failed', async () => {
    vi.mocked(classifyCards).mockRejectedValue(new Error('Failed to classify cards: 500'))

    await classifyCard(CARD.id, false)

    expect(useCardsStore().classificationErrors.get(CARD.id)).toBe('Could not classify the card. Try again later.')
  })

  it('clears an earlier error when the card is classified again', async () => {
    useCardsStore().stopClassifying(CARD.id, 'old error')
    vi.mocked(classifyCards).mockResolvedValue({ cards: [CLASSIFIED], failedIds: [] })

    await classifyCard(CARD.id, true)

    expect(useCardsStore().classificationErrors.has(CARD.id)).toBe(false)
  })
})
