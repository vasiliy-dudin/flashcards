import { describe, expect, it } from 'vitest'
import type { Card } from '../types'
import { countCardsByVerb, groupCardsByVerb } from './card-groups'

function makeCard(word: string): Card {
  return {
    id: word, word, definition: '', examples: [], dictionary: { transcription: '', meanings: [] }, aiExample: '',
    audioUrl: null, deckId: 'deck', tags: [], categories: ['General'], classifiedAt: null, interval: 0,
    dueDate: '2026-06-01', createdAt: '2026-06-01', inReview: false, archived: false, stability: null,
    difficulty: null, state: 0, dueAt: null, lastReviewAt: null, reps: 0, lapses: 0, scheduledDays: 0, learningStep: 0,
  }
}

function summarize(words: string[]): Array<[string, string[]]> {
  return groupCardsByVerb(words.map(makeCard)).map(group => [group.label, group.cards.map(card => card.word)])
}

describe('groupCardsByVerb', () => {
  it('puts the largest verb group first and Other last', () => {
    expect(summarize(['have a go', 'get over', 'affluent', 'got the chance', 'had a laugh', 'get a life'])).toEqual([
      ['get', ['get over', 'got the chance', 'get a life']],
      ['have', ['have a go', 'had a laugh']],
      ['Other', ['affluent']],
    ])
  })

  it('orders groups of the same size by verb', () => {
    expect(summarize(['take up', 'come across', 'take off', 'come by']).map(([label]) => label)).toEqual(['come', 'take'])
  })

  it('moves verbs with a single card into Other, keeping the incoming order', () => {
    expect(summarize(['take up', 'out of the blue', 'get over', 'get by'])).toEqual([
      ['get', ['get over', 'get by']],
      ['Other', ['take up', 'out of the blue']],
    ])
  })

  it('returns no groups for no cards', () => {
    expect(groupCardsByVerb([])).toEqual([])
  })
})

describe('countCardsByVerb', () => {
  it('counts cards per verb, most frequent first, then by verb', () => {
    expect(countCardsByVerb(['take up', 'get over', 'got by', 'come across', 'affluent'].map(makeCard))).toEqual([
      { verb: 'get', count: 2 },
      { verb: 'come', count: 1 },
      { verb: 'take', count: 1 },
    ])
  })
})
