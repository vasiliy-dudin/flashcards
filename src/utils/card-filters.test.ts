import { describe, expect, it } from 'vitest'
import type { Card } from '../types'
import {
  cardMatchesCategories,
  cardMatchesSearch,
  cardMatchesTags,
  cardMatchesKeywords,
  categoryFilterOptions,
  keywordFilterOptions,
  NOT_CLASSIFIED_FILTER,
  tagFilterOptions,
} from './card-filters'

function makeCard(overrides: Partial<Card>): Card {
  return {
    id: 'card', word: 'word', definition: '', examples: [], dictionary: { transcription: '', meanings: [] },
    aiExample: '', audioUrl: null, deckId: 'deck', tags: [], categories: ['General'], classifiedAt: '2026-06-01',
    interval: 0, dueDate: '2026-06-01', createdAt: '2026-06-01', inReview: false, archived: false,
    stability: null, difficulty: null, state: 0, dueAt: null, lastReviewAt: null, reps: 0, lapses: 0,
    scheduledDays: 0, learningStep: 0, ...overrides,
  }
}

describe('cardMatchesSearch', () => {
  const card = makeCard({ word: 'Come round', definition: 'Приходить в гости' })

  it('finds a card by its word or its translation, ignoring case and outer spaces', () => {
    expect(cardMatchesSearch(card, 'come')).toBe(true)
    expect(cardMatchesSearch(card, ' приходить ')).toBe(true)
    expect(cardMatchesSearch(card, 'leave')).toBe(false)
  })

  it('matches every card when the search is empty', () => {
    expect(cardMatchesSearch(card, '  ')).toBe(true)
  })
})

describe('cardMatchesTags', () => {
  const card = makeCard({ tags: ['Phrasal-verb/Get', 'Money'] })

  it('matches every card when no tag is selected', () => {
    expect(cardMatchesTags(card, [])).toBe(true)
  })

  it('matches a tag itself and tags nested under it', () => {
    expect(cardMatchesTags(card, ['Money'])).toBe(true)
    expect(cardMatchesTags(card, ['Phrasal-verb'])).toBe(true)
    expect(cardMatchesTags(card, ['Phrasal'])).toBe(false)
  })
})

describe('cardMatchesCategories', () => {
  const idiom = makeCard({ categories: ['Idioms & Expressions', 'Informal'] })
  const unclassified = makeCard({ categories: ['Phrasal Verbs'], classifiedAt: null })

  it('matches every card when no category is selected', () => {
    expect(cardMatchesCategories(idiom, [])).toBe(true)
  })

  it('matches any of the selected categories', () => {
    expect(cardMatchesCategories(idiom, ['Formal', 'Informal'])).toBe(true)
    expect(cardMatchesCategories(idiom, ['Formal'])).toBe(false)
  })

  it('matches unclassified cards by the Not classified option', () => {
    expect(cardMatchesCategories(unclassified, [NOT_CLASSIFIED_FILTER])).toBe(true)
    expect(cardMatchesCategories(idiom, [NOT_CLASSIFIED_FILTER])).toBe(false)
    expect(cardMatchesCategories(unclassified, ['Phrasal Verbs'])).toBe(true)
  })
})

describe('tagFilterOptions', () => {
  it('lists tags by name with card counts', () => {
    const cards = [makeCard({ tags: ['Work', 'Money'] }), makeCard({ tags: ['Money'] })]

    expect(tagFilterOptions(cards)).toEqual([
      { value: 'Money', label: 'Money (2)' },
      { value: 'Work', label: 'Work (1)' },
    ])
  })
})

describe('categoryFilterOptions', () => {
  it('lists present categories in the fixed order, then Not classified', () => {
    const cards = [
      makeCard({ categories: ['Informal'] }),
      makeCard({ categories: ['Phrasal Verbs', 'Informal'], classifiedAt: null }),
    ]

    expect(categoryFilterOptions(cards)).toEqual([
      { value: 'Phrasal Verbs', label: 'Phrasal Verbs (1)' },
      { value: 'Informal', label: 'Informal (2)' },
      { value: NOT_CLASSIFIED_FILTER, label: 'Not classified (1)' },
    ])
  })

  it('leaves out Not classified when every card is classified', () => {
    expect(categoryFilterOptions([makeCard({})])).toEqual([{ value: 'General', label: 'General (1)' }])
  })
})

describe('cardMatchesKeywords', () => {
  it('matches every card when no keyword is selected', () => {
    expect(cardMatchesKeywords(makeCard({ word: 'affluent' }), [])).toBe(true)
  })

  it('matches the base form of the leading verb and any other word', () => {
    expect(cardMatchesKeywords(makeCard({ word: 'got over it' }), ['get'])).toBe(true)
    expect(cardMatchesKeywords(makeCard({ word: 'take up' }), ['up', 'out'])).toBe(true)
    expect(cardMatchesKeywords(makeCard({ word: 'hard up' }), ['up'])).toBe(true)
    expect(cardMatchesKeywords(makeCard({ word: 'take up' }), ['get'])).toBe(false)
  })

  it('leaves out single words and stop words', () => {
    expect(cardMatchesKeywords(makeCard({ word: 'get' }), ['get'])).toBe(false)
    expect(cardMatchesKeywords(makeCard({ word: 'out of the blue' }), ['the'])).toBe(false)
  })
})

describe('keywordFilterOptions', () => {
  it('lists keywords found on 2+ cards, most frequent first, then by name', () => {
    const cards = ['get over', 'got up', 'take up', 'give up', 'hard up', 'take over', 'affluent']
      .map(word => makeCard({ word }))

    expect(keywordFilterOptions(cards)).toEqual([
      { value: 'up', label: 'up (4)' },
      { value: 'get', label: 'get (2)' },
      { value: 'over', label: 'over (2)' },
      { value: 'take', label: 'take (2)' },
    ])
  })
})
