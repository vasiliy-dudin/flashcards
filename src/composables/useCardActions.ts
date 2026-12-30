import { ref, type Ref } from 'vue'
import {
  deleteCard as deleteCardApi,
  generateContent as generateContentApi,
  resetProgress as resetProgressApi,
  updateCard as updateCardApi,
} from '../api/cards'
import { showErrorToast } from '../lib/toast'
import { useCardsStore } from '../stores/cards'
import { useSettingsStore } from '../stores/settings'
import { useTagsStore } from '../stores/tags'
import type { Card } from '../types'

interface UseCardActions {
  isUpdating: Ref<boolean>
  isDeleting: Ref<boolean>
  /** Each resolves to the card as the server saved it, or null when the action failed or another one is running */
  toggleReview: () => Promise<Card | null>
  resetProgress: () => Promise<Card | null>
  toggleArchive: () => Promise<Card | null>
  generateContent: () => Promise<Card | null>
  /** Resolves to true once the card is deleted */
  deleteCard: () => Promise<boolean>
}

/** Actions on one card; a failure is shown to the user and leaves the card as it was. */
export function useCardActions(getCard: () => Card): UseCardActions {
  const cardsStore = useCardsStore()
  const tagsStore = useTagsStore()
  const settingsStore = useSettingsStore()
  const isUpdating = ref(false)
  const isDeleting = ref(false)

  // `doneWord` completes "“word” could not be …". `pickSaved` limits what is copied into the store, so a slow
  // reply does not undo a change made to another field meanwhile.
  async function runUpdate(doneWord: string, request: (card: Card) => Promise<Card>, pickSaved: (saved: Card) => Partial<Card>): Promise<Card | null> {
    if (isUpdating.value) return null
    const card = getCard()
    isUpdating.value = true
    try {
      const saved = await request(card)
      cardsStore.updateCard(card.id, pickSaved(saved))
      return saved
    } catch (err) {
      reportFailure(doneWord, card, err)
      return null
    } finally {
      isUpdating.value = false
    }
  }

  function reportFailure(doneWord: string, card: Card, err: unknown): void {
    console.error(`[useCardActions] card could not be ${doneWord}:`, card.id, err)
    showErrorToast(`“${card.word}” could not be ${doneWord}. Try again.`)
  }

  function toggleReview(): Promise<Card | null> {
    const inReview = !getCard().inReview
    return runUpdate(
      inReview ? 'sent to review' : 'removed from review',
      card => updateCardApi(card.id, { inReview }),
      saved => ({ inReview: saved.inReview }),
    )
  }

  function toggleArchive(): Promise<Card | null> {
    const archived = !getCard().archived
    return runUpdate(
      archived ? 'archived' : 'unarchived',
      card => updateCardApi(card.id, { archived }),
      saved => ({ archived: saved.archived }),
    )
  }

  function resetProgress(): Promise<Card | null> {
    return runUpdate('reset', card => resetProgressApi(card.id), saved => saved)
  }

  async function generateContent(): Promise<Card | null> {
    if (isUpdating.value) return null
    const { id } = getCard()
    const customPrompt = settingsStore.settings.aiPrompt.trim() || undefined
    cardsStore.startGenerating(id)
    try {
      return await runUpdate(
        'filled with AI data',
        card => generateContentApi(card.id, customPrompt),
        ({ dictionary, aiExample }) => ({ dictionary, aiExample }),
      )
    } finally {
      cardsStore.stopGenerating(id)
    }
  }

  async function deleteCard(): Promise<boolean> {
    if (isDeleting.value) return false
    const card = getCard()
    isDeleting.value = true
    try {
      await deleteCardApi(card.id)
      card.tags.forEach(tag => tagsStore.decrementTag(tag))
      cardsStore.removeCard(card.id)
      return true
    } catch (err) {
      reportFailure('deleted', card, err)
      return false
    } finally {
      isDeleting.value = false
    }
  }

  return { isUpdating, isDeleting, toggleReview, resetProgress, toggleArchive, generateContent, deleteCard }
}
