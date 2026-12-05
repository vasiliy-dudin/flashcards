import { defineStore } from 'pinia'
import { ref } from 'vue'
import { toLocalDateString } from '../../shared/fsrs'
import type { Card } from '../types'

export const useCardsStore = defineStore('cards', () => {
  const cards = ref<Card[]>([])
  const pendingGenerationIds = ref<Set<string>>(new Set())
  const pendingClassificationIds = ref<Set<string>>(new Set())
  /** Why the last classification of a card failed; cleared when it is classified again */
  const classificationErrors = ref<Map<string, string>>(new Map())
  // Keyed by local day so yesterday's count stops applying after midnight without a reload
  const newIntroduced = ref<{ day: string; count: number }>({ day: '', count: 0 })

  /** Returns how many new cards were answered for the first time today, for the daily new-card limit. */
  function newCardsIntroducedToday(now: Date): number {
    return newIntroduced.value.day === toLocalDateString(now) ? newIntroduced.value.count : 0
  }

  function setNewCardsIntroducedToday(count: number, now: Date): void {
    newIntroduced.value = { day: toLocalDateString(now), count }
  }

  function recordNewCardIntroduced(now: Date): void {
    setNewCardsIntroducedToday(newCardsIntroducedToday(now) + 1, now)
  }

  function addCard(card: Card): void {
    cards.value.push(card)
  }

  function removeCard(id: string): void {
    cards.value = cards.value.filter((c) => c.id !== id)
  }

  function updateCard(id: string, patch: Partial<Card>): void {
    const index = cards.value.findIndex((c) => c.id === id)
    if (index !== -1) {
      cards.value[index] = { ...cards.value[index], ...patch }
    }
  }

  function setCards(next: Card[]): void {
    cards.value = next
  }

  function getCardById(id: string): Card | undefined {
    return cards.value.find((c) => c.id === id)
  }

  function startGenerating(id: string): void {
    pendingGenerationIds.value.add(id)
  }

  function stopGenerating(id: string): void {
    pendingGenerationIds.value.delete(id)
  }

  /** Returns what AI is doing with the card, for its progress indicator, or null when nothing. */
  function aiActivityLabel(id: string): string | null {
    if (pendingGenerationIds.value.has(id)) return 'Generating AI data'
    if (pendingClassificationIds.value.has(id)) return 'Classifying'
    return null
  }

  function startClassifying(id: string): void {
    pendingClassificationIds.value.add(id)
    classificationErrors.value.delete(id)
  }

  function stopClassifying(id: string, error?: string): void {
    pendingClassificationIds.value.delete(id)
    if (error) classificationErrors.value.set(id, error)
  }

  /** Forgets a failed classification, e.g. once the user has set the categories by hand. */
  function clearClassificationError(id: string): void {
    classificationErrors.value.delete(id)
  }

  return {
    cards,
    pendingGenerationIds,
    pendingClassificationIds,
    classificationErrors,
    setCards,
    addCard,
    removeCard,
    updateCard,
    getCardById,
    startGenerating,
    stopGenerating,
    aiActivityLabel,
    startClassifying,
    stopClassifying,
    clearClassificationError,
    newCardsIntroducedToday,
    setNewCardsIntroducedToday,
    recordNewCardIntroduced,
  }
})
