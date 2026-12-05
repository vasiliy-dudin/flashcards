import { extractBaseVerb } from '../../shared/category-rules'
import type { Card } from '../types'

/** A verb needs this many cards for its own group; rarer verbs go to Other, so groups stay meaningful */
export const MIN_VERB_GROUP_SIZE = 2
export const OTHER_GROUP_LABEL = 'Other'
// Not a word, so it cannot collide with a verb's key
const OTHER_GROUP_KEY = '#other'

export interface VerbCount {
  verb: string
  count: number
}

/** Returns how many cards start with each verb, most frequent first, then by verb. */
export function countCardsByVerb(cards: readonly Card[]): VerbCount[] {
  const counts = new Map<string, number>()
  cards.forEach(card => {
    const verb = extractBaseVerb(card.word)
    if (verb !== null) counts.set(verb, (counts.get(verb) ?? 0) + 1)
  })
  return [...counts.entries()]
    .map(([verb, count]) => ({ verb, count }))
    .sort((a, b) => b.count - a.count || a.verb.localeCompare(b.verb))
}

export interface CardGroup {
  key: string
  label: string
  cards: Card[]
}

/**
 * Splits cards into groups by the verb their expression starts with, largest group first, keeping the
 * cards' order inside each group. Cards without a verb, or with a rare one, form a final Other group.
 */
export function groupCardsByVerb(cards: readonly Card[]): CardGroup[] {
  const cardsByVerb = new Map<string, Card[]>()
  const other: Card[] = []
  for (const card of cards) {
    const verb = extractBaseVerb(card.word)
    if (verb === null) other.push(card)
    else cardsByVerb.set(verb, [...(cardsByVerb.get(verb) ?? []), card])
  }
  const verbGroups: CardGroup[] = []
  for (const [verb, verbCards] of cardsByVerb) {
    if (verbCards.length >= MIN_VERB_GROUP_SIZE) verbGroups.push({ key: verb, label: verb, cards: verbCards })
    else other.push(...verbCards)
  }
  verbGroups.sort((a, b) => b.cards.length - a.cards.length || a.label.localeCompare(b.label))
  // Rare verbs were moved after the cards without one; restore the incoming order within Other
  const otherCards = new Set(other)
  const otherInOrder = cards.filter(card => otherCards.has(card))
  return otherInOrder.length > 0
    ? [...verbGroups, { key: OTHER_GROUP_KEY, label: OTHER_GROUP_LABEL, cards: otherInOrder }]
    : verbGroups
}
