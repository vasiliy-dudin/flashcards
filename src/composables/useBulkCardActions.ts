import { nextTick, ref, type Ref } from 'vue'
import {
  deleteCard as deleteCardApi,
  generateContent as generateContentApi,
  regenerateExample as regenerateExampleApi,
  resetProgress as resetProgressApi,
  updateCard as updateCardApi,
} from '../api/cards'
import { showSuccessToast } from '../lib/toast'
import { useCardsStore } from '../stores/cards'
import { useDecksStore } from '../stores/decks'
import { useSettingsStore } from '../stores/settings'
import { useTagsStore } from '../stores/tags'
import type { Card } from '../types'
import { countCards } from '../utils/count-cards'

interface UseBulkCardActions {
  isBulkLoading: Ref<boolean>
  /** User-facing result of the last action when it failed for some cards */
  bulkError: Ref<string>
  sendToReview: () => Promise<void>
  removeFromReview: () => Promise<void>
  moveToDeck: (deckId: string) => Promise<void>
  resetProgress: () => Promise<void>
  generateAiData: () => Promise<void>
  deleteSelected: () => Promise<void>
}

/** Actions on the selected cards; each leaves selected only the cards it failed for. */
export function useBulkCardActions(selectedIds: Ref<Set<string>>): UseBulkCardActions {
  const cardsStore = useCardsStore()
  const decksStore = useDecksStore()
  const tagsStore = useTagsStore()
  const settingsStore = useSettingsStore()
  const isBulkLoading = ref(false)
  const bulkError = ref('')

  // Runs one action at a time over the selected cards. Every card counts on its own: the ones the server
  // changed are applied even if others failed. `doneWord` completes "… could not be" in the error.
  async function runBulk<T>(doneWord: string, request: (id: string) => Promise<T>, apply: (id: string, result: T) => void): Promise<void> {
    if (isBulkLoading.value) return
    isBulkLoading.value = true
    bulkError.value = ''
    const ids = [...selectedIds.value]
    try {
      const results = await Promise.allSettled(ids.map(id => request(id)))
      // Read before applying: the list drops the selection when its cards change
      const selectedNow = selectedIds.value
      const failedIds: string[] = []
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          apply(ids[index], result.value)
        } else {
          failedIds.push(ids[index])
          console.error(`[useBulkCardActions] card could not be ${doneWord}:`, ids[index], result.reason)
        }
      })
      await nextTick()
      selectedIds.value = new Set(failedIds.filter(id => selectedNow.has(id)))
      if (failedIds.length > 0) {
        bulkError.value = `${failedIds.length} of ${countCards(ids.length)} could not be ${doneWord}. Try again.`
      }
    } finally {
      isBulkLoading.value = false
    }
  }

  function updateSelected(doneWord: string, patch: Partial<Card>): Promise<void> {
    return runBulk(doneWord, id => updateCardApi(id, patch), id => cardsStore.updateCard(id, patch))
  }

  // Moved cards may stay on the page (a tag, a category), so a message says where they went
  async function moveToDeck(deckId: string): Promise<void> {
    let movedCount = 0
    await runBulk('moved', id => updateCardApi(id, { deckId }), id => {
      cardsStore.updateCard(id, { deckId })
      movedCount++
    })
    const deckName = decksStore.getDeckById(deckId)?.name
    if (movedCount > 0 && deckName !== undefined) showSuccessToast(`${countCards(movedCount)} moved to ${deckName}`)
  }

  function deleteSelected(): Promise<void> {
    return runBulk('deleted', deleteCardApi, id => {
      cardsStore.getCardById(id)?.tags.forEach(tag => tagsStore.decrementTag(tag))
      cardsStore.removeCard(id)
    })
  }

  function resetProgress(): Promise<void> {
    return runBulk('reset', resetProgressApi, (id, card) => cardsStore.updateCard(id, card))
  }

  async function generateAiData(): Promise<void> {
    if (isBulkLoading.value) return
    const customPrompt = settingsStore.settings.aiPrompt.trim() || undefined
    const ids = [...selectedIds.value]
    ids.forEach(id => cardsStore.startGenerating(id))
    try {
      await runBulk(
        'filled with AI data',
        id => cardsStore.getCardById(id)?.aiExample ? regenerateExampleApi(id, customPrompt) : generateContentApi(id, customPrompt),
        (id, { dictionary, aiExample }) => cardsStore.updateCard(id, { dictionary, aiExample }),
      )
    } finally {
      ids.forEach(id => cardsStore.stopGenerating(id))
    }
  }

  return {
    isBulkLoading,
    bulkError,
    sendToReview: () => updateSelected('sent to review', { inReview: true }),
    removeFromReview: () => updateSelected('removed from review', { inReview: false }),
    moveToDeck,
    resetProgress,
    generateAiData,
    deleteSelected,
  }
}
