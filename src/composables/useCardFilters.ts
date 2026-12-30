import { computed, ref, type ComputedRef, type Ref } from 'vue'
import type { MultiSelectOption } from '../components/MultiSelectDropdown.vue'
import type { Card } from '../types'
import {
  cardMatchesCategories,
  cardMatchesKeywords,
  cardMatchesSearch,
  cardMatchesTags,
  categoryFilterOptions,
  keywordFilterOptions,
  tagFilterOptions,
  type CategoryFilterValue,
} from '../utils/card-filters'

interface UseCardFilters {
  searchText: Ref<string>
  showArchived: Ref<boolean>
  selectedTags: Ref<string[]>
  selectedCategories: Ref<CategoryFilterValue[]>
  selectedKeywords: Ref<string[]>
  tagOptions: ComputedRef<MultiSelectOption<string>[]>
  categoryOptions: ComputedRef<MultiSelectOption<CategoryFilterValue>[]>
  keywordOptions: ComputedRef<MultiSelectOption<string>[]>
  /** Values picked in the tag, category and keyword filters together */
  pickedCount: ComputedRef<number>
  /** True when the search or a filter narrows the list */
  isFiltering: ComputedRef<boolean>
  filteredCards: ComputedRef<Card[]>
  clearFilters: () => void
}

/** Search and filters of a card list. Filters of different kinds combine with AND, values inside one with OR. */
export function useCardFilters(getCards: () => Card[], initialKeywords: readonly string[]): UseCardFilters {
  const searchText = ref('')
  const showArchived = ref(false)
  const selectedTags = ref<string[]>([])
  const selectedCategories = ref<CategoryFilterValue[]>([])
  const selectedKeywords = ref<string[]>([...initialKeywords])

  // Options count only the cards of the archived state being shown, so they match the list
  const shownStateCards = computed<Card[]>(() => getCards().filter(card => card.archived === showArchived.value))
  const tagOptions = computed(() => tagFilterOptions(shownStateCards.value))
  const categoryOptions = computed(() => categoryFilterOptions(shownStateCards.value))
  const keywordOptions = computed(() => keywordFilterOptions(shownStateCards.value))

  const pickedCount = computed<number>(() =>
    selectedTags.value.length + selectedCategories.value.length + selectedKeywords.value.length)
  const isFiltering = computed<boolean>(() => pickedCount.value > 0 || searchText.value.trim() !== '')

  const filteredCards = computed<Card[]>(() => shownStateCards.value.filter(card =>
    cardMatchesSearch(card, searchText.value) &&
    cardMatchesTags(card, selectedTags.value) &&
    cardMatchesCategories(card, selectedCategories.value) &&
    cardMatchesKeywords(card, selectedKeywords.value),
  ))

  function clearFilters(): void {
    searchText.value = ''
    selectedTags.value = []
    selectedCategories.value = []
    selectedKeywords.value = []
  }

  return {
    searchText, showArchived, selectedTags, selectedCategories, selectedKeywords,
    tagOptions, categoryOptions, keywordOptions, pickedCount, isFiltering, filteredCards, clearFilters,
  }
}
