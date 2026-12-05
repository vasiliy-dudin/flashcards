// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { eq } from 'drizzle-orm'
import { db } from '../db/index.js'
import { cards, llmUsage } from '../db/schema.js'
import type { ClassifyItem, ClassifyResultItem } from './classify-prompt.js'
import { classifyCards } from './classifyCards.js'
import type { LlmProvider } from './llm.js'

const LIMIT_ENV = { GEMINI_RPM: '1000', GEMINI_RPD: '1000', GEMINI_BATCH_SIZE: '2', GEMINI_QUEUE_WINDOW_MS: '10' }
const CLASSIFIED_AT = '2099-01-01T00:00:00.000Z'

type ClassifyMock = LlmProvider['classifyCardsBatch']

function insertCard(id: string, word: string, overrides: Partial<typeof cards.$inferInsert> = {}): void {
  db.insert(cards).values({
    id, word, definition: `перевод ${word}`, examples: [], dictionary: { transcription: '', meanings: [] },
    aiExample: '', deckId: 'deck', tags: [], interval: 0, dueDate: '2099-01-01', createdAt: '2099-01-01',
    inReview: false, archived: false, ...overrides,
  }).run()
}

function readCard(id: string): typeof cards.$inferSelect | undefined {
  return db.select().from(cards).where(eq(cards.id, id)).get()
}

function verdict(index: number, overrides: Partial<ClassifyResultItem> = {}): ClassifyResultItem {
  return { index, isPhrasalVerb: false, isIdiomOrExpression: false, register: 'neutral', tags: [], ...overrides }
}

// Answers every item with the same verdict, so tests can focus on one aspect
function answerAll(overrides: Partial<ClassifyResultItem> = {}): ReturnType<typeof vi.fn<ClassifyMock>> {
  return vi.fn<ClassifyMock>(async (items: ClassifyItem[]) => items.map(item => verdict(item.index, overrides)))
}

function providerWith(classifyMock: ClassifyMock): () => LlmProvider {
  return () => ({ generateCardContent: vi.fn(), generateCardContentBatch: vi.fn(), classifyCardsBatch: classifyMock })
}

describe('classifyCards', () => {
  beforeEach(() => {
    Object.assign(process.env, LIMIT_ENV)
    db.delete(cards).run()
    db.delete(llmUsage).run()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    for (const name of Object.keys(LIMIT_ENV)) delete process.env[name]
    vi.restoreAllMocks()
  })

  it('saves categories from rules and AI, suggested tags and the classification time', async () => {
    insertCard('c1', 'out of the blue', { tags: ['Time'] })
    const classify = answerAll({ isIdiomOrExpression: true, register: 'informal', tags: ['surprise'] })

    const result = await classifyCards(['c1'], { force: false, createProvider: providerWith(classify) })

    expect(result).toMatchObject({ failedIds: [], cards: [{ id: 'c1' }] })
    const saved = readCard('c1')
    expect(saved?.categories).toEqual(['Idioms & Expressions', 'Informal'])
    expect(saved?.tags).toEqual(['Time', 'Surprise'])
    expect(saved?.classifiedAt).not.toBeNull()
  })

  it('sends numbered items and topic tags only, never card ids', async () => {
    insertCard('c1', 'pass out', { tags: ['Health'] })
    insertCard('c2', 'loaded', { tags: ['Phrasal-verb/Get'] })
    const classify = answerAll()

    await classifyCards(['c1', 'c2'], { force: false, createProvider: providerWith(classify) })

    const [items, vocabulary] = classify.mock.calls[0]
    expect(items.map(item => item.index)).toEqual([1, 2])
    expect(JSON.stringify(items)).not.toContain('c1')
    expect(vocabulary).toEqual(['Health'])
  })

  it('skips classified cards unless forced', async () => {
    insertCard('c1', 'pass out', { classifiedAt: CLASSIFIED_AT })
    const classify = answerAll()

    await expect(classifyCards(['c1'], { force: false, createProvider: providerWith(classify) }))
      .resolves.toEqual({ cards: [], failedIds: [] })
    expect(classify).not.toHaveBeenCalled()

    await classifyCards(['c1'], { force: true, createProvider: providerWith(classify) })
    expect(readCard('c1')?.classifiedAt).not.toBe(CLASSIFIED_AT)
  })

  it('splits the cards into batches of GEMINI_BATCH_SIZE', async () => {
    for (const id of ['c1', 'c2', 'c3']) insertCard(id, `word ${id}`)
    const classify = answerAll()

    const result = await classifyCards(['c1', 'c2', 'c3'], { force: false, createProvider: providerWith(classify) })

    expect(classify.mock.calls.map(([items]) => items.length)).toEqual([2, 1])
    expect(result.cards).toHaveLength(3)
  })

  it('stops at a failed batch and reports the rest as failed', async () => {
    for (const id of ['c1', 'c2', 'c3']) insertCard(id, `word ${id}`)
    const classify = vi.fn<ClassifyMock>().mockRejectedValue(new Error('Unexpected classification response shape'))

    const result = await classifyCards(['c1', 'c2', 'c3'], { force: false, createProvider: providerWith(classify) })

    expect(classify).toHaveBeenCalledTimes(1)
    expect(result.cards).toEqual([])
    expect(result.failedIds).toEqual(['c1', 'c2', 'c3'])
    expect(result.error).toBe('AI classification is unavailable right now. Try again later.')
    expect(readCard('c1')?.classifiedAt).toBeNull()
  })

  it('says when the daily limit is reached', async () => {
    process.env.GEMINI_RPD = '1'
    db.insert(llmUsage).values({ date: new Date().toISOString().slice(0, 10), requestCount: 1 }).run()
    insertCard('c1', 'pass out')

    const result = await classifyCards(['c1'], { force: false, createProvider: providerWith(answerAll()) })

    expect(result).toEqual({ cards: [], failedIds: ['c1'], error: 'The daily AI limit is reached. Try again tomorrow.' })
  })

  it('reports cards the model did not answer for', async () => {
    insertCard('c1', 'pass out')
    insertCard('c2', 'loaded')
    const classify = vi.fn<ClassifyMock>(async () => [verdict(1)])

    const result = await classifyCards(['c1', 'c2'], { force: false, createProvider: providerWith(classify) })

    expect(result.cards.map(card => card.id)).toEqual(['c1'])
    expect(result.failedIds).toEqual(['c2'])
  })

  it('keeps a manual category edit made while AI was answering', async () => {
    insertCard('c1', 'loaded')
    const classify = vi.fn<ClassifyMock>(async (items: ClassifyItem[]) => {
      db.update(cards).set({ categories: ['Formal'], classifiedAt: CLASSIFIED_AT }).where(eq(cards.id, 'c1')).run()
      return items.map(item => verdict(item.index, { register: 'informal' }))
    })

    await classifyCards(['c1'], { force: false, createProvider: providerWith(classify) })

    expect(readCard('c1')?.categories).toEqual(['Formal'])
  })

  it('adds suggested tags to tags the user set while AI was answering', async () => {
    insertCard('c1', 'loaded')
    const classify = vi.fn<ClassifyMock>(async (items: ClassifyItem[]) => {
      db.update(cards).set({ tags: ['Money'] }).where(eq(cards.id, 'c1')).run()
      return items.map(item => verdict(item.index, { tags: ['People'] }))
    })

    await classifyCards(['c1'], { force: false, createProvider: providerWith(classify) })

    expect(readCard('c1')?.tags).toEqual(['Money', 'People'])
  })

  it('reports every card as failed when AI is not configured', async () => {
    insertCard('c1', 'pass out')
    const createProvider = (): LlmProvider => {
      throw new Error('GEMINI_API_KEY environment variable is not set')
    }

    const result = await classifyCards(['c1'], { force: false, createProvider })

    expect(result).toEqual({ cards: [], failedIds: ['c1'], error: 'AI classification is unavailable right now. Try again later.' })
  })
})
