import { computed, ref, type ComputedRef, type Ref } from 'vue'
import { classifyCards, fetchAllCards } from '../api/cards'
import { applyClassifiedCards, CLASSIFY_FAILED_MESSAGE } from '../lib/card-classification'
import { useCardsStore } from '../stores/cards'
import type { Card } from '../types'

/**
 * Cards per request: matches the server's default AI batch (GEMINI_BATCH_SIZE), so a request makes one AI call.
 * Several calls to a slow model in one request outlasted the 60 s proxy timeout of nginx.
 */
export const BULK_CLASSIFY_CHUNK_SIZE = 6
const REQUEST_FAILED_MESSAGE = 'The server did not answer. Try again later.'

export interface BulkClassifyProgress {
  done: number
  total: number
}

export interface BulkClassifyOutcome {
  classified: number
  alreadyClassified: number
  failed: number
  /** Cards never sent because the run stopped */
  notStarted: number
  stopReason?: string
  /** The run reclassified cards that were classified already */
  force?: boolean
}

export interface BulkClassifySummary {
  variant: 'success' | 'warning'
  text: string
}

interface UseBulkClassify {
  progress: Ref<BulkClassifyProgress | null>
  summary: Ref<BulkClassifySummary | null>
  isRunning: ComputedRef<boolean>
  classifySelected: (ids: readonly string[], force?: boolean) => Promise<void>
}

function countCards(count: number): string {
  return `${count} card${count === 1 ? '' : 's'}`
}

function splitIntoChunks<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let start = 0; start < items.length; start += size) chunks.push(items.slice(start, start + size))
  return chunks
}

// The server may have saved results although the response was lost, e.g. after a proxy timeout.
// A card whose classification time changed since the request was sent was classified by that request.
async function readSavedClassifications(previousClassifiedAt: ReadonlyMap<string, string | null>): Promise<Card[]> {
  const chunk = [...previousClassifiedAt.keys()]
  try {
    const cards = await fetchAllCards()
    return cards.filter(card =>
      previousClassifiedAt.has(card.id) && card.classifiedAt !== null && card.classifiedAt !== previousClassifiedAt.get(card.id),
    )
  } catch (err) {
    console.error('[useBulkClassify] could not read the cards back after a failed request:', chunk, err)
    return []
  }
}

/** Returns the message shown when a bulk classification ends. */
export function summarizeBulkClassify(outcome: BulkClassifyOutcome): BulkClassifySummary {
  const parts: string[] = []
  const attempted = outcome.classified + outcome.failed + outcome.notStarted
  if (attempted > 0) parts.push(`${outcome.force ? 'Reclassified' : 'Classified'} ${countCards(outcome.classified)}.`)
  if (outcome.alreadyClassified > 0) {
    parts.push(`${countCards(outcome.alreadyClassified)} already classified; use Reclassify with AI to redo them.`)
  }
  if (outcome.failed > 0) parts.push(`${countCards(outcome.failed)} could not be classified.`)
  if (outcome.stopReason) parts.push(`Stopped: ${outcome.stopReason}`)
  if (outcome.notStarted > 0) {
    // Cards left by a reclassification keep their old categories, so the Not classified filter does not find them
    const hint = outcome.force ? 'they keep their previous categories.' : 'the Not classified filter finds them.'
    parts.push(`${countCards(outcome.notStarted)} not processed; ${hint}`)
  }
  const hasProblems = outcome.failed > 0 || outcome.notStarted > 0
  return { variant: hasProblems ? 'warning' : 'success', text: parts.join(' ') }
}

/** Classifies (or with force, reclassifies) selected cards with AI in parts, with progress; stops when AI fails. */
export function useBulkClassify(): UseBulkClassify {
  const cardsStore = useCardsStore()
  const progress = ref<BulkClassifyProgress | null>(null)
  const summary = ref<BulkClassifySummary | null>(null)
  const isRunning = computed<boolean>(() => progress.value !== null)

  // Returns the reason to stop the run, if AI failed for the whole chunk
  async function classifyChunk(chunk: string[], outcome: BulkClassifyOutcome): Promise<string | undefined> {
    const previousClassifiedAt = new Map(chunk.map(id => [id, cardsStore.getCardById(id)?.classifiedAt ?? null]))
    chunk.forEach(id => cardsStore.startClassifying(id))
    let failedIds: readonly string[] = chunk
    let error: string | undefined = REQUEST_FAILED_MESSAGE
    try {
      const result = await classifyCards(chunk, outcome.force === true)
      applyClassifiedCards(result.cards)
      failedIds = result.failedIds
      error = result.error
    } catch (err) {
      console.error('[useBulkClassify] classify request failed:', chunk, err)
      const saved = await readSavedClassifications(previousClassifiedAt)
      applyClassifiedCards(saved)
      failedIds = chunk.filter(id => !saved.some(card => card.id === id))
      error = failedIds.length > 0 ? REQUEST_FAILED_MESSAGE : undefined
    } finally {
      chunk.forEach(id => cardsStore.stopClassifying(id, failedIds.includes(id) ? error ?? CLASSIFY_FAILED_MESSAGE : undefined))
    }
    outcome.failed += failedIds.length
    outcome.classified += chunk.length - failedIds.length
    return error
  }

  // force reclassifies every selected card, overwriting AI results and manual category edits alike
  async function classifySelected(ids: readonly string[], force = false): Promise<void> {
    if (isRunning.value) return
    const pending = force ? [...ids] : ids.filter(id => cardsStore.getCardById(id)?.classifiedAt === null)
    const outcome: BulkClassifyOutcome = {
      classified: 0, alreadyClassified: ids.length - pending.length, failed: 0, notStarted: 0, force,
    }
    const chunks = splitIntoChunks(pending, BULK_CLASSIFY_CHUNK_SIZE)
    summary.value = null
    progress.value = { done: 0, total: pending.length }
    let done = 0
    try {
      for (const [position, chunk] of chunks.entries()) {
        const stopReason = await classifyChunk(chunk, outcome)
        done += chunk.length
        progress.value = { done, total: pending.length }
        if (stopReason) {
          outcome.stopReason = stopReason
          outcome.notStarted = chunks.slice(position + 1).flat().length
          break
        }
      }
    } finally {
      progress.value = null
    }
    summary.value = summarizeBulkClassify(outcome)
  }

  return { progress, summary, isRunning, classifySelected }
}
