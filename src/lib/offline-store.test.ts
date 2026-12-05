import { beforeEach, describe, expect, it } from 'vitest'
import 'fake-indexeddb/auto'

import type { Card, Deck, Tag } from '../types'
import {
  addPendingReview,
  db,
  deletePendingReviews,
  loadCards,
  loadDecks,
  loadPendingReviews,
  loadTags,
  saveCards,
  saveDecks,
  saveTags,
} from './offline-store'
import type { RatedPendingReview } from './offline-store'

const MOCK_CARD: Card = {
  id: 'card-1',
  word: 'serendipity',
  definition: 'happy accident',
  examples: [],
  dictionary: { transcription: 'ˌserənˈdɪpɪti', meanings: ['a pleasant surprise'] },
  aiExample: 'It was pure serendipity.',
  audioUrl: '/audio/serendipity.mp3',
  deckId: 'deck-1',
  tags: [],
  categories: [],
  classifiedAt: null,
  interval: 1,
  dueDate: '2026-06-01',
  createdAt: '2026-05-30',
  inReview: false,
  archived: false,
  stability: null,
  difficulty: null,
  state: 2,
  dueAt: '2026-06-01T00:00:00.000Z',
  lastReviewAt: '2026-05-31T00:00:00.000Z',
  reps: 1,
  lapses: 0,
  scheduledDays: 1,
  learningStep: 0,
}

const MOCK_DECK: Deck = {
  id: 'deck-1',
  name: 'My Deck',
  parentId: null,
  createdAt: '2026-05-30',
}

const MOCK_TAG: Tag = { name: 'grammar', cardCount: 3 }

beforeEach(async () => {
  await db.cards.clear()
  await db.decks.clear()
  await db.tags.clear()
  await db.pendingReviews.clear()
})

describe('cards', () => {
  it('saves and loads cards', async () => {
    await saveCards([MOCK_CARD])
    const result = await loadCards()
    expect(result).toHaveLength(1)
    expect(result[0]).toEqual(MOCK_CARD)
  })

  it('bulkPut overwrites on re-sync', async () => {
    await saveCards([MOCK_CARD])
    await saveCards([{ ...MOCK_CARD, interval: 5 }])
    const result = await loadCards()
    expect(result).toHaveLength(1)
    expect(result[0].interval).toBe(5)
  })

  it('gives cards cached before categories existed no categories and no classification', async () => {
    const { categories: _categories, classifiedAt: _classifiedAt, ...olderCard } = MOCK_CARD
    await db.cards.put(olderCard as Card)

    const [result] = await loadCards()

    expect(result.categories).toEqual([])
    expect(result.classifiedAt).toBeNull()
  })
})

describe('decks', () => {
  it('saves and loads decks', async () => {
    await saveDecks([MOCK_DECK])
    const result = await loadDecks()
    expect(result).toHaveLength(1)
    expect(result[0]).toEqual(MOCK_DECK)
  })
})

describe('tags', () => {
  it('saves and loads tags', async () => {
    await saveTags([MOCK_TAG])
    const result = await loadTags()
    expect(result).toHaveLength(1)
    expect(result[0]).toEqual(MOCK_TAG)
  })
})

function makeRatedReview(id: string): RatedPendingReview {
  return {
    id,
    cardId: 'card-1',
    reviewedAt: '2026-05-30T10:00:00Z',
    rating: 3,
    timeZone: 'UTC',
  }
}

describe('pendingReviews', () => {
  it('stores a rated review under its review id', async () => {
    await addPendingReview(makeRatedReview('review-1'))
    const result = await loadPendingReviews()
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({ id: 'review-1', cardId: 'card-1', rating: 3 })
  })

  it('deletes only the given reviews', async () => {
    await addPendingReview(makeRatedReview('review-1'))
    await addPendingReview(makeRatedReview('review-2'))
    await deletePendingReviews(['review-1'])
    expect((await loadPendingReviews()).map(r => r.id)).toEqual(['review-2'])
  })
})
