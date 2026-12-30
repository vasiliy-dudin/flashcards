import { WORD_CATEGORIES, type WordCategory } from '../../shared/categories'
import { extractKeywords } from '../../shared/category-rules'
import { isTagInTree } from '../../shared/tags'
import type { MultiSelectOption } from '../components/MultiSelectDropdown.vue'
import type { Card } from '../types'

/** Category filter option for cards AI has not classified yet */
export const NOT_CLASSIFIED_FILTER = 'not-classified'
export type CategoryFilterValue = WordCategory | typeof NOT_CLASSIFIED_FILTER

const NOT_CLASSIFIED_LABEL = 'Not classified'
// A word on a single card would only repeat the search box and make the list long
const MIN_KEYWORD_CARDS = 2

/** Returns true when the word or the translation contains the text; an empty search matches every card. */
export function cardMatchesSearch(card: Card, searchText: string): boolean {
  const query = searchText.trim().toLowerCase()
  return card.word.toLowerCase().includes(query) || card.definition.toLowerCase().includes(query)
}

/** Returns true when the card has one of the tags or a tag nested under one; no tags selected matches every card. */
export function cardMatchesTags(card: Card, selectedTags: readonly string[]): boolean {
  if (selectedTags.length === 0) return true
  return selectedTags.some(filter => card.tags.some(tag => isTagInTree(tag, filter)))
}

/** Returns true when the card has one of the selected categories (or is unclassified, if that is selected); none selected matches all. */
export function cardMatchesCategories(card: Card, selected: readonly CategoryFilterValue[]): boolean {
  if (selected.length === 0) return true
  return selected.some(value =>
    value === NOT_CLASSIFIED_FILTER ? card.classifiedAt === null : card.categories.includes(value),
  )
}

/** Returns true when the card's expression contains one of the selected keywords; none selected matches all. */
export function cardMatchesKeywords(card: Card, selectedKeywords: readonly string[]): boolean {
  if (selectedKeywords.length === 0) return true
  return extractKeywords(card.word).some(keyword => selectedKeywords.includes(keyword))
}

function withCount(label: string, count: number): string {
  return `${label} (${count})`
}

/** Returns a filter option for every tag on the cards, sorted by name, with card counts. */
export function tagFilterOptions(cards: readonly Card[]): MultiSelectOption<string>[] {
  const counts = new Map<string, number>()
  cards.forEach(card => card.tags.forEach(tag => counts.set(tag, (counts.get(tag) ?? 0) + 1)))
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([tag, count]) => ({ value: tag, label: withCount(tag, count) }))
}

/** Returns filter options for the categories present on the cards, then "Not classified" if any card is. */
export function categoryFilterOptions(cards: readonly Card[]): MultiSelectOption<CategoryFilterValue>[] {
  const options: MultiSelectOption<CategoryFilterValue>[] = WORD_CATEGORIES
    .map(category => ({ category, count: cards.filter(card => card.categories.includes(category)).length }))
    .filter(({ count }) => count > 0)
    .map(({ category, count }) => ({ value: category, label: withCount(category, count) }))
  const notClassifiedCount = cards.filter(card => card.classifiedAt === null).length
  if (notClassifiedCount > 0) {
    options.push({ value: NOT_CLASSIFIED_FILTER, label: withCount(NOT_CLASSIFIED_LABEL, notClassifiedCount) })
  }
  return options
}

/** Returns a filter option for every keyword found on 2+ cards, most frequent first, then by name. */
export function keywordFilterOptions(cards: readonly Card[]): MultiSelectOption<string>[] {
  const counts = new Map<string, number>()
  cards.forEach(card => extractKeywords(card.word).forEach(keyword => counts.set(keyword, (counts.get(keyword) ?? 0) + 1)))
  return [...counts.entries()]
    .filter(([, count]) => count >= MIN_KEYWORD_CARDS)
    .sort(([wordA, countA], [wordB, countB]) => countB - countA || wordA.localeCompare(wordB))
    .map(([keyword, count]) => ({ value: keyword, label: withCount(keyword, count) }))
}
