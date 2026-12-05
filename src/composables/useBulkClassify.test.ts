import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useCardsStore } from '../stores/cards'
import type { Card } from '../types'
import { BULK_CLASSIFY_CHUNK_SIZE, summarizeBulkClassify, useBulkClassify } from './useBulkClassify'

vi.mock('../api/cards', () => ({ classifyCards: vi.fn(), fetchAllCards: vi.fn() }))

import { classifyCards, fetchAllCards } from '../api/cards'

const DAILY_LIMIT = 'The daily AI limit is reached. Try again tomorrow.'
const NO_ANSWER = 'The server did not answer. Try again later.'

function makeCard(id: string, classifiedAt: string | null = null): Card {
  return {
    id, word: id, definition: '', examples: [], dictionary: { transcription: '', meanings: [] }, aiExample: '',
    audioUrl: null, deckId: 'deck', tags: [], categories: ['General'], classifiedAt, interval: 0,
    dueDate: '2026-06-01', createdAt: '2026-06-01', inReview: false, archived: false, stability: null,
    difficulty: null, state: 0, dueAt: null, lastReviewAt: null, reps: 0, lapses: 0, scheduledDays: 0, learningStep: 0,
  }
}

function classifiedVersion(id: string): Card {
  return { ...makeCard(id, '2026-06-02T00:00:00.000Z'), categories: ['Informal'] }
}

function idsFrom(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `card-${index}`)
}

describe('useBulkClassify', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(classifyCards).mockReset()
    vi.mocked(fetchAllCards).mockReset().mockResolvedValue([])
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  it('sends only unclassified cards, in chunks, and reports the result', async () => {
    const ids = idsFrom(BULK_CLASSIFY_CHUNK_SIZE + 1)
    useCardsStore().setCards([...ids.map(id => makeCard(id)), makeCard('done', '2026-06-01T00:00:00.000Z')])
    vi.mocked(classifyCards).mockImplementation(async (chunk: string[]) => ({ cards: chunk.map(classifiedVersion), failedIds: [] }))
    const bulk = useBulkClassify()

    await bulk.classifySelected([...ids, 'done'])

    expect(vi.mocked(classifyCards).mock.calls.map(([chunk, force]) => [chunk.length, force]))
      .toEqual([[BULK_CLASSIFY_CHUNK_SIZE, false], [1, false]])
    expect(useCardsStore().getCardById('card-0')?.categories).toEqual(['Informal'])
    expect(bulk.isRunning.value).toBe(false)
    expect(bulk.summary.value).toEqual({
      variant: 'success',
      text: `Classified ${BULK_CLASSIFY_CHUNK_SIZE + 1} cards. 1 card already classified; use Reclassify with AI to redo them.`,
    })
  })

  it('shows progress while a chunk is being classified', async () => {
    useCardsStore().setCards([makeCard('a')])
    let finish: () => void = () => undefined
    vi.mocked(classifyCards).mockReturnValue(new Promise(resolve => {
      finish = () => resolve({ cards: [classifiedVersion('a')], failedIds: [] })
    }))
    const bulk = useBulkClassify()

    const run = bulk.classifySelected(['a'])
    expect(bulk.progress.value).toEqual({ done: 0, total: 1 })
    expect(useCardsStore().pendingClassificationIds.has('a')).toBe(true)
    finish()
    await run

    expect(bulk.progress.value).toBeNull()
    expect(useCardsStore().pendingClassificationIds.has('a')).toBe(false)
  })

  it('stops when AI fails and marks the failed cards', async () => {
    const ids = idsFrom(BULK_CLASSIFY_CHUNK_SIZE * 2 + 1)
    useCardsStore().setCards(ids.map(id => makeCard(id)))
    vi.mocked(classifyCards).mockImplementation(async (chunk: string[]) => ({ cards: [], failedIds: chunk, error: DAILY_LIMIT }))
    const bulk = useBulkClassify()

    await bulk.classifySelected(ids)

    expect(classifyCards).toHaveBeenCalledTimes(1)
    expect(useCardsStore().classificationErrors.get('card-0')).toBe(DAILY_LIMIT)
    expect(useCardsStore().classificationErrors.has(`card-${BULK_CLASSIFY_CHUNK_SIZE}`)).toBe(false)
    expect(bulk.summary.value?.variant).toBe('warning')
    expect(bulk.summary.value?.text).toContain(`Stopped: ${DAILY_LIMIT}`)
  })

  it('stops when the request itself fails', async () => {
    useCardsStore().setCards([makeCard('a')])
    vi.mocked(classifyCards).mockRejectedValue(new Error('Failed to classify cards: 500'))
    const bulk = useBulkClassify()

    await bulk.classifySelected(['a'])

    expect(useCardsStore().classificationErrors.get('a')).toBe(NO_ANSWER)
    expect(bulk.summary.value?.text).toBe(`Classified 0 cards. 1 card could not be classified. Stopped: ${NO_ANSWER}`)
  })

  it('counts the cards the server saved although the response was lost, and goes on', async () => {
    const ids = idsFrom(BULK_CLASSIFY_CHUNK_SIZE + 1)
    useCardsStore().setCards(ids.map(id => makeCard(id)))
    vi.mocked(classifyCards)
      .mockRejectedValueOnce(new Error('Failed to classify cards: 504'))
      .mockImplementation(async (chunk: string[]) => ({ cards: chunk.map(classifiedVersion), failedIds: [] }))
    vi.mocked(fetchAllCards).mockResolvedValue(ids.slice(0, BULK_CLASSIFY_CHUNK_SIZE).map(classifiedVersion))
    const bulk = useBulkClassify()

    await bulk.classifySelected(ids)

    expect(classifyCards).toHaveBeenCalledTimes(2)
    expect(useCardsStore().getCardById('card-0')?.categories).toEqual(['Informal'])
    expect(useCardsStore().classificationErrors.size).toBe(0)
    expect(bulk.summary.value?.variant).toBe('success')
  })

  it('reports only the cards the server did not save when the response was lost', async () => {
    useCardsStore().setCards([makeCard('a'), makeCard('b')])
    vi.mocked(classifyCards).mockRejectedValue(new Error('Failed to classify cards: 504'))
    vi.mocked(fetchAllCards).mockResolvedValue([classifiedVersion('a'), makeCard('b')])
    const bulk = useBulkClassify()

    await bulk.classifySelected(['a', 'b'])

    expect(useCardsStore().classificationErrors.has('a')).toBe(false)
    expect(useCardsStore().classificationErrors.get('b')).toBe(NO_ANSWER)
    expect(bulk.summary.value?.text).toBe(`Classified 1 card. 1 card could not be classified. Stopped: ${NO_ANSWER}`)
  })

  it('continues after cards AI did not answer for', async () => {
    const ids = idsFrom(BULK_CLASSIFY_CHUNK_SIZE + 1)
    useCardsStore().setCards(ids.map(id => makeCard(id)))
    vi.mocked(classifyCards).mockImplementation(async (chunk: string[]) => ({
      cards: chunk.slice(1).map(classifiedVersion), failedIds: [chunk[0]],
    }))
    const bulk = useBulkClassify()

    await bulk.classifySelected(ids)

    expect(classifyCards).toHaveBeenCalledTimes(2)
    expect(useCardsStore().classificationErrors.get('card-0')).toBe('Could not classify the card. Try again later.')
  })
})

describe('useBulkClassify with force', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(classifyCards).mockReset()
    vi.mocked(fetchAllCards).mockReset().mockResolvedValue([])
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  it('reclassifies classified cards too', async () => {
    useCardsStore().setCards([makeCard('a'), makeCard('done', '2026-06-01T00:00:00.000Z')])
    vi.mocked(classifyCards).mockImplementation(async (chunk: string[]) => ({ cards: chunk.map(classifiedVersion), failedIds: [] }))
    const bulk = useBulkClassify()

    await bulk.classifySelected(['a', 'done'], true)

    expect(classifyCards).toHaveBeenCalledWith(['a', 'done'], true)
    expect(bulk.summary.value).toEqual({ variant: 'success', text: 'Reclassified 2 cards.' })
  })

  it('after a lost response counts only cards whose classification time changed', async () => {
    const before = '2026-06-01T00:00:00.000Z'
    useCardsStore().setCards([makeCard('a', before), makeCard('b', before)])
    vi.mocked(classifyCards).mockRejectedValue(new Error('Failed to classify cards: 504'))
    vi.mocked(fetchAllCards).mockResolvedValue([classifiedVersion('a'), makeCard('b', before)])
    const bulk = useBulkClassify()

    await bulk.classifySelected(['a', 'b'], true)

    expect(useCardsStore().classificationErrors.has('a')).toBe(false)
    expect(useCardsStore().classificationErrors.get('b')).toBe(NO_ANSWER)
  })
})

describe('summarizeBulkClassify', () => {
  it('says when every selected card was already classified', () => {
    expect(summarizeBulkClassify({ classified: 0, alreadyClassified: 3, failed: 0, notStarted: 0 })).toEqual({
      variant: 'success',
      text: '3 cards already classified; use Reclassify with AI to redo them.',
    })
  })

  it('tells how to find the cards left after a stop', () => {
    const summary = summarizeBulkClassify({
      classified: 20, alreadyClassified: 0, failed: 20, notStarted: 15, stopReason: DAILY_LIMIT,
    })

    expect(summary.text).toBe(
      `Classified 20 cards. 20 cards could not be classified. Stopped: ${DAILY_LIMIT} ` +
      '15 cards not processed; the Not classified filter finds them.',
    )
  })

  it('says that cards left by a reclassification keep their categories', () => {
    const summary = summarizeBulkClassify({
      classified: 6, alreadyClassified: 0, failed: 6, notStarted: 3, stopReason: DAILY_LIMIT, force: true,
    })

    expect(summary.text).toBe(
      `Reclassified 6 cards. 6 cards could not be classified. Stopped: ${DAILY_LIMIT} ` +
      '3 cards not processed; they keep their previous categories.',
    )
  })
})
