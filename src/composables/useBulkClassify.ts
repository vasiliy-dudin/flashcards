import { computed, ref, type ComputedRef, type Ref } from 'vue'
import { classifyCards } from '../api/cards'
import { applyClassifiedCards, CLASSIFY_FAILED_MESSAGE } from '../lib/card-classification'
import { useCardsStore } from '../stores/cards'

/** Cards per request: a few AI calls each, so progress moves steadily and no request runs into a timeout */
export const BULK_CLASSIFY_CHUNK_SIZE = 20
const REQUEST_FAILED_MESSAGE = 'Classification failed. Try again later.'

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
}

export interface BulkClassifySummary {
  variant: 'success' | 'warning'
  text: string
}

interface UseBulkClassify {
  progress: Ref<BulkClassifyProgress | null>
  summary: Ref<BulkClassifySummary | null>
  isRunning: ComputedRef<boolean>
  classifySelected: (ids: readonly string[]) => Promise<void>
}

function countCards(count: number): string {
  return `${count} card${count === 1 ? '' : 's'}`
}

function splitIntoChunks<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let start = 0; start < items.length; start += size) chunks.push(items.slice(start, start + size))
  return chunks
}

/** Returns the message shown when a bulk classification ends. */
export function summarizeBulkClassify(outcome: BulkClassifyOutcome): BulkClassifySummary {
  const parts: string[] = []
  const attempted = outcome.classified + outcome.failed + outcome.notStarted
  if (attempted > 0) parts.push(`Classified ${countCards(outcome.classified)}.`)
  if (outcome.alreadyClassified > 0) {
    parts.push(`${countCards(outcome.alreadyClassified)} already classified; use Reclassify with AI in a card menu to redo one.`)
  }
  if (outcome.failed > 0) parts.push(`${countCards(outcome.failed)} could not be classified.`)
  if (outcome.stopReason) parts.push(`Stopped: ${outcome.stopReason}`)
  if (outcome.notStarted > 0) parts.push(`${countCards(outcome.notStarted)} not processed; the Not classified filter finds them.`)
  const hasProblems = outcome.failed > 0 || outcome.notStarted > 0
  return { variant: hasProblems ? 'warning' : 'success', text: parts.join(' ') }
}

/** Classifies selected cards with AI in parts, with progress; stops when AI fails, e.g. at the daily limit. */
export function useBulkClassify(): UseBulkClassify {
  const cardsStore = useCardsStore()
  const progress = ref<BulkClassifyProgress | null>(null)
  const summary = ref<BulkClassifySummary | null>(null)
  const isRunning = computed<boolean>(() => progress.value !== null)

  // Returns the reason to stop the run, if AI failed for the whole chunk
  async function classifyChunk(chunk: string[], outcome: BulkClassifyOutcome): Promise<string | undefined> {
    chunk.forEach(id => cardsStore.startClassifying(id))
    let failedIds: readonly string[] = chunk
    let error: string | undefined = REQUEST_FAILED_MESSAGE
    try {
      const result = await classifyCards(chunk, false)
      applyClassifiedCards(result.cards)
      failedIds = result.failedIds
      error = result.error
    } catch (err) {
      console.error('[useBulkClassify] classify request failed:', chunk, err)
    } finally {
      chunk.forEach(id => cardsStore.stopClassifying(id, failedIds.includes(id) ? error ?? CLASSIFY_FAILED_MESSAGE : undefined))
    }
    outcome.failed += failedIds.length
    outcome.classified += chunk.length - failedIds.length
    return error
  }

  async function classifySelected(ids: readonly string[]): Promise<void> {
    if (isRunning.value) return
    const pending = ids.filter(id => cardsStore.getCardById(id)?.classifiedAt === null)
    const outcome: BulkClassifyOutcome = { classified: 0, alreadyClassified: ids.length - pending.length, failed: 0, notStarted: 0 }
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
