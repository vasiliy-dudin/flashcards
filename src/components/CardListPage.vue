<template>
  <main class="card-list-page">
    <header class="card-list-page__header">
      <h2 class="card-list-page__title">{{ title }}</h2>
      <AppButton
        variant="brand"
        appearance="accent"
        size="s"
        :disabled="!isOnline"
        :title="!isOnline ? 'Not available offline' : undefined"
        @click="showAddModal = true"
      ><wa-icon slot="start" name="plus" />Add card</AppButton>
    </header>

    <div class="card-list-page__toolbar">
      <div class="card-list-page__filters" role="group" aria-label="Filters">
        <SearchInput v-model="searchText" placeholder="Search cards…" />
        <MultiSelectDropdown
          v-model="selectedTags"
          :label="filterLabel('Tags', selectedTags)"
          :options="tagOptions"
          empty-text="No tags on these cards"
        />
        <MultiSelectDropdown
          v-model="selectedCategories"
          :label="filterLabel('Categories', selectedCategories)"
          :options="categoryOptions"
          empty-text="No cards here yet"
        />
        <MultiSelectDropdown
          v-model="selectedKeywords"
          :label="filterLabel('Keyword', selectedKeywords)"
          :options="keywordOptions"
          empty-text="No words repeated across expressions here"
        />
      </div>
      <div class="card-list-page__view-options" role="group" aria-label="View options">
        <SortSelect v-model:sort-value="sortValue" :group-by="groupBy" @update:group-by="uiStore.setGroupBy" />
        <AppButton
          size="s"
          :active="settingsStore.settings.showTranslation"
          title="Toggle translation"
          @click="settingsStore.updateSettings({ showTranslation: !settingsStore.settings.showTranslation })"
        ><wa-icon name="language" label="Show translation" /></AppButton>
        <ViewToggle :model-value="viewMode" @update:model-value="uiStore.setViewMode" />
      </div>
    </div>

    <div class="card-list-page__summary">
      <p class="card-list-page__count">{{ filteredCards.length }} card{{ filteredCards.length !== 1 ? 's' : '' }}</p>
      <AppButton
        v-if="selectedIds.size < filteredCards.length"
        size="s"
        appearance="plain"
        @click="selectedIds = new Set(filteredCards.map(card => card.id))"
      >Select all</AppButton>
      <ArchiveToggle v-model="showArchived" class="card-list-page__archive-toggle" />
    </div>

    <CardBulkToolbar v-model:selectedIds="selectedIds" />

    <CardCollection
      v-model:selectedIds="selectedIds"
      :cards="sortedFilteredCards"
      :view-mode="viewMode"
      :group-by="groupBy"
      @open="openCardId = $event.id"
    />

    <AddCardModal v-if="showAddModal" v-model="showAddModal" :deck-id="addCardDeckId" :initial-tags="addCardInitialTags" />
    <CardDetailModal v-if="openCard" :model-value="true" :card="openCard" @update:model-value="openCardId = null" />
  </main>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import type { Card, SortValue } from '../types'
import { useCardsStore } from '../stores/cards'
import { useSettingsStore } from '../stores/settings'
import { useUiStore } from '../stores/ui'
import { useOnline } from '../composables/useOnline'
import { sortCards } from '../utils/sortCards'
import {
  cardMatchesCategories,
  cardMatchesTags,
  cardMatchesKeywords,
  categoryFilterOptions,
  keywordFilterOptions,
  tagFilterOptions,
  type CategoryFilterValue,
} from '../utils/card-filters'
import AddCardModal from './AddCardModal.vue'
import AppButton from './AppButton.vue'
import ArchiveToggle from './ArchiveToggle.vue'
import CardBulkToolbar from './CardBulkToolbar.vue'
import CardCollection from './CardCollection.vue'
import CardDetailModal from './CardDetailModal.vue'
import MultiSelectDropdown from './MultiSelectDropdown.vue'
import type { MultiSelectOption } from './MultiSelectDropdown.vue'
import SearchInput from './SearchInput.vue'
import SortSelect from './SortSelect.vue'
import ViewToggle from './ViewToggle.vue'

const { title, cards, addCardDeckId, addCardInitialTags, initialKeywords = [] } = defineProps<{
  title: string
  /** Every card of the page (a deck, a tag); the filters narrow them down */
  cards: Card[]
  /** Deck that "Add card" puts new cards into; empty for none */
  addCardDeckId: string
  addCardInitialTags?: string[]
  /** Keyword filter to start with, e.g. the verb of a sidebar verb link */
  initialKeywords?: string[]
}>()

const cardsStore = useCardsStore()
const settingsStore = useSettingsStore()
const uiStore = useUiStore()
const { viewMode, groupBy } = storeToRefs(uiStore)
const { isOnline } = useOnline()

const searchText = ref('')
const showArchived = ref(false)
const selectedTags = ref<string[]>([])
const selectedCategories = ref<CategoryFilterValue[]>([])
const selectedKeywords = ref<string[]>([...initialKeywords])
const sortValue = ref<SortValue>('createdAt:desc')
const showAddModal = ref(false)
// Read from the store, so the open card shows changes made while it is open (e.g. background classification)
const openCardId = ref<string | null>(null)
const openCard = computed<Card | undefined>(() => (openCardId.value ? cardsStore.getCardById(openCardId.value) : undefined))
const selectedIds = ref<Set<string>>(new Set())

// Options count only the cards of the archived state being shown, so they match the list
const shownStateCards = computed<Card[]>(() => cards.filter(card => card.archived === showArchived.value))
const tagOptions = computed<MultiSelectOption<string>[]>(() => tagFilterOptions(shownStateCards.value))
const categoryOptions = computed<MultiSelectOption<CategoryFilterValue>[]>(() => categoryFilterOptions(shownStateCards.value))
const keywordOptions = computed<MultiSelectOption<string>[]>(() => keywordFilterOptions(shownStateCards.value))

function filterLabel(name: string, selected: readonly string[]): string {
  return selected.length > 0 ? `${name} (${selected.length})` : name
}

const filteredCards = computed<Card[]>(() => {
  const query = searchText.value.toLowerCase()
  return shownStateCards.value.filter(card =>
    (query === '' || card.word.toLowerCase().includes(query)) &&
    cardMatchesTags(card, selectedTags.value) &&
    cardMatchesCategories(card, selectedCategories.value) &&
    cardMatchesKeywords(card, selectedKeywords.value),
  )
})

const sortedFilteredCards = computed<Card[]>(() => sortCards(filteredCards.value, sortValue.value))

watch(filteredCards, () => { selectedIds.value = new Set() })
</script>

<style lang="scss" scoped>
.card-list-page {
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-m);
  padding: var(--wa-space-xl);
  height: 100%;
  overflow-y: auto;
  // A short list (e.g. archived cards) drops the scrollbar, which would shift right-aligned controls
  scrollbar-gutter: stable;
}

.card-list-page__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--wa-space-m);
}

.card-list-page__title {
  font-size: var(--wa-font-size-xl);
  font-weight: var(--wa-font-weight-bold);
}

// What to find on the left, how to show it on the right; the right group wraps under the filters when space runs out
.card-list-page__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--wa-space-s) var(--wa-space-l);
}

.card-list-page__filters,
.card-list-page__view-options,
.card-list-page__summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--wa-space-s);
}

// Holds the height of the small "Select all" button, so the row does not jump when the button hides.
// The token is in em, so the small font size makes it match a size="s" control.
.card-list-page__summary {
  min-height: var(--wa-form-control-height);
  font-size: var(--wa-font-size-s);
}

.card-list-page__count {
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-quiet);
}

.card-list-page__archive-toggle {
  margin-left: auto;
}

@media (max-width: #{$bp-mobile}) {
  .card-list-page {
    padding: var(--wa-space-m);
  }

  // Buttons grow to the touch target on phones (styles/layout.scss)
  .card-list-page__summary {
    min-height: var(--touch-target-size);
  }
}
</style>
