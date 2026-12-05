import { eq, inArray } from 'drizzle-orm'
import { isCategoryLikeTag } from '../../shared/categories.js'
import { categorizeWithAi } from '../../shared/category-rules.js'
import { getLlmLimits } from '../config/llmLimits.js'
import { db } from '../db/index.js'
import { cards } from '../db/schema.js'
import type { ClassifyItem, ClassifyResultItem } from './classify-prompt.js'
import { createLlmProvider, type LlmProvider } from './llm.js'
import { callLlmWithLimits, DAILY_LIMIT_MESSAGE } from './llmCall.js'
import { mergeSuggestedTags } from './suggestedTags.js'
import { listTagNames } from './tagList.js'

type CardRow = typeof cards.$inferSelect

export interface ClassifyCardsResult {
  /** Cards classified by this call (or edited by the user while it ran), as they are now */
  cards: CardRow[]
  /** Requested cards that stay unclassified: AI failed, gave no answer for them, or the run stopped */
  failedIds: string[]
  /** User-facing reason when AI failed */
  error?: string
}

export interface ClassifyCardsOptions {
  /** Classify again cards that are already classified or were edited manually */
  force: boolean
  createProvider?: () => LlmProvider
}

interface BatchOutcome {
  saved: CardRow[]
  unansweredIds: string[]
}

// Items are numbered from 1 in the prompt: the model echoes the number, so card ids never reach it
const FIRST_ITEM_INDEX = 1
const DAILY_LIMIT_ERROR = 'The daily AI limit is reached. Try again tomorrow.'
const AI_UNAVAILABLE_ERROR = 'AI classification is unavailable right now. Try again later.'

function selectCardsToClassify(ids: readonly string[], force: boolean): CardRow[] {
  const rows = db.select().from(cards).where(inArray(cards.id, [...ids])).all()
  return force ? rows : rows.filter(row => row.classifiedAt === null)
}

function splitIntoBatches<T>(items: readonly T[], size: number): T[][] {
  const batches: T[][] = []
  for (let start = 0; start < items.length; start += size) batches.push(items.slice(start, start + size))
  return batches
}

function toClassifyItems(batch: readonly CardRow[]): ClassifyItem[] {
  return batch.map((card, position) => ({
    index: position + FIRST_ITEM_INDEX,
    word: card.word,
    definition: card.definition,
    currentTags: card.tags,
  }))
}

// callLlmWithLimits wraps the final error, so the daily-limit error is found through its cause
function describeFailure(error: unknown): string {
  const rootError = error instanceof Error && error.cause instanceof Error ? error.cause : error
  return rootError instanceof Error && rootError.message === DAILY_LIMIT_MESSAGE ? DAILY_LIMIT_ERROR : AI_UNAVAILABLE_ERROR
}

// Re-read after the AI call: the user may have edited the card meanwhile, and their edit wins
function saveClassification(requested: CardRow, verdict: ClassifyResultItem, knownTags: string[]): CardRow | undefined {
  const current = db.select().from(cards).where(eq(cards.id, requested.id)).get()
  if (!current || current.classifiedAt !== requested.classifiedAt) return current
  const [row] = db.update(cards)
    .set({
      categories: categorizeWithAi(current.word, current.definition, verdict),
      tags: mergeSuggestedTags(current.tags, verdict.tags, knownTags),
      classifiedAt: new Date().toISOString(),
    })
    .where(eq(cards.id, current.id))
    .returning()
    .all()
  return row
}

async function classifyBatch(batch: readonly CardRow[], provider: LlmProvider): Promise<BatchOutcome> {
  // Read per batch, so tags created for one batch can be reused by the next
  const tagVocabulary = listTagNames().filter(tag => !isCategoryLikeTag(tag))
  const verdicts = await callLlmWithLimits(() => provider.classifyCardsBatch(toClassifyItems(batch), tagVocabulary))
  const verdictsByIndex = new Map(verdicts.map(verdict => [verdict.index, verdict]))
  const outcome: BatchOutcome = { saved: [], unansweredIds: [] }
  batch.forEach((card, position) => {
    const verdict = verdictsByIndex.get(position + FIRST_ITEM_INDEX)
    if (!verdict) {
      outcome.unansweredIds.push(card.id)
      return
    }
    const saved = saveClassification(card, verdict, tagVocabulary)
    if (saved) outcome.saved.push(saved)
  })
  return outcome
}

// Stops at the first failed batch: after a quota or outage error the next request would fail the same way
async function classifyInBatches(batches: readonly CardRow[][], provider: LlmProvider): Promise<ClassifyCardsResult> {
  const result: ClassifyCardsResult = { cards: [], failedIds: [] }
  for (const [position, batch] of batches.entries()) {
    try {
      const outcome = await classifyBatch(batch, provider)
      result.cards.push(...outcome.saved)
      result.failedIds.push(...outcome.unansweredIds)
    } catch (error) {
      console.error('[classifyCards] batch failed:', batch.map(card => card.word), error)
      result.failedIds.push(...batches.slice(position).flat().map(card => card.id))
      result.error = describeFailure(error)
      break
    }
  }
  if (result.failedIds.length > 0 && !result.error) {
    console.warn('[classifyCards] AI gave no answer for cards:', result.failedIds)
  }
  return result
}

/**
 * Classifies the cards with AI on top of the rules and adds suggested topic tags. Cards that are already
 * classified are skipped unless forced; ids of missing cards are ignored. Returns saved and failed cards.
 */
export async function classifyCards(ids: readonly string[], options: ClassifyCardsOptions): Promise<ClassifyCardsResult> {
  const pending = selectCardsToClassify(ids, options.force)
  if (pending.length === 0) return { cards: [], failedIds: [] }
  try {
    const provider = (options.createProvider ?? createLlmProvider)()
    return await classifyInBatches(splitIntoBatches(pending, getLlmLimits().batchSize), provider)
  } catch (error) {
    console.error('[classifyCards] could not start:', error)
    return { cards: [], failedIds: pending.map(card => card.id), error: AI_UNAVAILABLE_ERROR }
  }
}
