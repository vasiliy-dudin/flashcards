import { classifyCards } from '../api/cards'
import { useCardsStore } from '../stores/cards'
import { useTagsStore } from '../stores/tags'
import type { Card } from '../types'

/** Shown on a card AI did not classify when the server gave no reason */
export const CLASSIFY_FAILED_MESSAGE = 'Could not classify the card. Try again later.'

/** Copies classification results into the client caches, keeping the sidebar tag counts in step. */
export function applyClassifiedCards(classified: readonly Card[]): void {
  const cardsStore = useCardsStore()
  const tagsStore = useTagsStore()
  for (const card of classified) {
    const previousTags = cardsStore.getCardById(card.id)?.tags ?? []
    card.tags.filter(tag => !previousTags.includes(tag)).forEach(tag => tagsStore.upsertTag(tag))
    // Tags change on the server only by additions here, but another device may have removed one meanwhile
    previousTags.filter(tag => !card.tags.includes(tag)).forEach(tag => tagsStore.decrementTag(tag))
    cardsStore.updateCard(card.id, { categories: card.categories, tags: card.tags, classifiedAt: card.classifiedAt })
  }
}

/** Classifies one card with AI while the card shows progress; a failure is kept on the card for display. */
export async function classifyCard(id: string, force: boolean): Promise<void> {
  const cardsStore = useCardsStore()
  cardsStore.startClassifying(id)
  let error: string | undefined
  try {
    const result = await classifyCards([id], force)
    applyClassifiedCards(result.cards)
    if (result.failedIds.includes(id)) error = result.error ?? CLASSIFY_FAILED_MESSAGE
  } catch (err) {
    console.error('[card-classification] classifyCard failed:', id, err)
    error = CLASSIFY_FAILED_MESSAGE
  } finally {
    cardsStore.stopClassifying(id, error)
  }
}
