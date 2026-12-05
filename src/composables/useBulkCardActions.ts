import { ref, type Ref } from 'vue'
import {
  deleteCard as deleteCardApi,
  generateContent as generateContentApi,
  regenerateExample as regenerateExampleApi,
  resetProgress as resetProgressApi,
  updateCard as updateCardApi,
} from '../api/cards'
import { useCardsStore } from '../stores/cards'
import { useSettingsStore } from '../stores/settings'
import { useTagsStore } from '../stores/tags'
import type { Card } from '../types'

interface UseBulkCardActions {
  isBulkLoading: Ref<boolean>
  bulkGenerateError: Ref<string>
  sendToReview: () => Promise<void>
  removeFromReview: () => Promise<void>
  resetProgress: () => Promise<void>
  generateAiData: () => Promise<void>
  deleteSelected: () => Promise<void>
}

/** Actions on the selected cards; each clears the selection when it succeeds. */
export function useBulkCardActions(selectedIds: Ref<Set<string>>): UseBulkCardActions {
  const cardsStore = useCardsStore()
  const tagsStore = useTagsStore()
  const settingsStore = useSettingsStore()
  const isBulkLoading = ref(false)
  const bulkGenerateError = ref('')

  // Runs one action at a time over the current selection; the action gets the selected ids
  async function runBulk(name: string, action: (ids: string[]) => Promise<void>): Promise<void> {
    if (isBulkLoading.value) return
    isBulkLoading.value = true
    try {
      await action([...selectedIds.value])
      selectedIds.value = new Set()
    } catch (err) {
      console.error(`[useBulkCardActions] ${name} failed:`, err)
    } finally {
      isBulkLoading.value = false
    }
  }

  function updateSelected(name: string, patch: Partial<Card>): Promise<void> {
    return runBulk(name, async ids => {
      await Promise.all(ids.map(id => updateCardApi(id, patch)))
      ids.forEach(id => cardsStore.updateCard(id, patch))
    })
  }

  function deleteSelected(): Promise<void> {
    return runBulk('Bulk delete', async ids => {
      const toDelete = ids.map(id => cardsStore.getCardById(id)).filter((card): card is Card => card !== undefined)
      await Promise.all(ids.map(id => deleteCardApi(id)))
      toDelete.forEach(card => {
        card.tags.forEach(tag => tagsStore.decrementTag(tag))
        cardsStore.removeCard(card.id)
      })
    })
  }

  function resetProgress(): Promise<void> {
    return runBulk('Bulk reset progress', async ids => {
      const updatedCards = await Promise.all(ids.map(id => resetProgressApi(id)))
      updatedCards.forEach(card => cardsStore.updateCard(card.id, card))
    })
  }

  // Failures of single cards are counted and reported, so the other cards are still saved
  async function generateForCards(ids: string[]): Promise<void> {
    const customPrompt = settingsStore.settings.aiPrompt.trim() || undefined
    ids.forEach(id => cardsStore.startGenerating(id))
    try {
      const results = await Promise.allSettled(ids.map(id =>
        cardsStore.getCardById(id)?.aiExample ? regenerateExampleApi(id, customPrompt) : generateContentApi(id, customPrompt),
      ))
      let failureCount = 0
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          cardsStore.updateCard(result.value.id, { dictionary: result.value.dictionary, aiExample: result.value.aiExample })
        } else {
          failureCount++
          console.error('[useBulkCardActions] Bulk generate failed for card:', ids[index], result.reason)
        }
      })
      bulkGenerateError.value = failureCount > 0
        ? `${failureCount} of ${ids.length} card${ids.length === 1 ? '' : 's'} failed to generate. See console for details.`
        : ''
    } finally {
      ids.forEach(id => cardsStore.stopGenerating(id))
    }
  }

  return {
    isBulkLoading,
    bulkGenerateError,
    sendToReview: () => updateSelected('Bulk send to review', { inReview: true }),
    removeFromReview: () => updateSelected('Bulk remove from review', { inReview: false }),
    resetProgress,
    generateAiData: () => runBulk('Bulk generate', generateForCards),
    deleteSelected,
  }
}
