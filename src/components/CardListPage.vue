<template>
  <div class="card-list-page">
    <header class="card-list-page__header">
      <h1 class="card-list-page__title">{{ title }}</h1>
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
      <div class="card-list-page__find">
        <SearchInput v-model="searchText" class="card-list-page__search" placeholder="Search cards…" />
        <AppButton v-if="isMobile" size="s" @click="showFiltersDrawer = true">
          {{ pickedCount > 0 ? `Filters (${pickedCount})` : 'Filters' }}
        </AppButton>
        <CardFilterControls
          v-else
          v-bind="filterOptions"
          v-model:selected-tags="selectedTags"
          v-model:selected-categories="selectedCategories"
          v-model:selected-keywords="selectedKeywords"
        />
      </div>
      <CardViewControls v-if="!isMobile" v-model:sort-value="sortValue" />
    </div>

    <div class="card-list-page__summary">
      <p class="card-list-page__count">{{ countCards(filteredCards.length) }}</p>
      <AppButton
        v-if="selectedIds.size < filteredCards.length"
        size="s"
        appearance="plain"
        @click="selectedIds = new Set(filteredCards.map(card => card.id))"
      >Select all</AppButton>
      <ArchiveToggle v-model="showArchived" class="card-list-page__archive-toggle" />
    </div>

    <CardBulkToolbar v-model:selectedIds="selectedIds" />

    <div v-if="filteredCards.length === 0" class="card-list-page__empty">
      <p>{{ emptyText }}</p>
      <AppButton v-if="isFiltering" size="s" @click="clearFilters">Clear filters</AppButton>
    </div>
    <CardCollection
      v-else
      v-model:selectedIds="selectedIds"
      :cards="sortedFilteredCards"
      :view-mode="settingsStore.settings.viewMode"
      :group-by="uiStore.groupBy"
      @open="openCardId = $event.id"
    />

    <AppDrawer v-if="isMobile && showFiltersDrawer" label="Filters and view" @closed="showFiltersDrawer = false">
      <div class="card-list-page__drawer">
        <CardFilterControls
          v-bind="filterOptions"
          v-model:selected-tags="selectedTags"
          v-model:selected-categories="selectedCategories"
          v-model:selected-keywords="selectedKeywords"
        />
        <CardViewControls v-model:sort-value="sortValue" />
      </div>
      <template #footer>
        <AppButton v-if="isFiltering" @click="clearFilters">Clear filters</AppButton>
        <AppButton variant="brand" appearance="accent" data-drawer="close">Show {{ countCards(filteredCards.length) }}</AppButton>
      </template>
    </AppDrawer>
    <AddCardModal v-if="showAddModal" v-model="showAddModal" :deck-id="addCardDeckId" :initial-tags="addCardInitialTags" />
    <CardDetailModal v-if="openCard" :model-value="true" :card="openCard" @update:model-value="openCardId = null" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Card, SortValue } from '../types'
import { useCardsStore } from '../stores/cards'
import { useSettingsStore } from '../stores/settings'
import { useUiStore } from '../stores/ui'
import { useCardFilters } from '../composables/useCardFilters'
import { useIsMobile } from '../composables/useIsMobile'
import { useOnline } from '../composables/useOnline'
import { countCards } from '../utils/count-cards'
import { sortCards } from '../utils/sortCards'
import AddCardModal from './AddCardModal.vue'
import AppButton from './AppButton.vue'
import AppDrawer from './AppDrawer.vue'
import ArchiveToggle from './ArchiveToggle.vue'
import CardBulkToolbar from './CardBulkToolbar.vue'
import CardCollection from './CardCollection.vue'
import CardDetailModal from './CardDetailModal.vue'
import CardFilterControls from './CardFilterControls.vue'
import CardViewControls from './CardViewControls.vue'
import SearchInput from './SearchInput.vue'

const { title, cards, addCardDeckId, addCardInitialTags, initialKeywords = [] } = defineProps<{
  title: string
  /** Every card of the page (a deck, a tag); the filters narrow them down */
  cards: Card[]
  /** Deck preselected in "Add card"; empty on pages that span decks */
  addCardDeckId: string
  addCardInitialTags?: string[]
  /** Keyword filter to start with, e.g. the verb of a sidebar verb link */
  initialKeywords?: string[]
}>()

const cardsStore = useCardsStore()
const settingsStore = useSettingsStore()
const uiStore = useUiStore()
const { isOnline } = useOnline()
const isMobile = useIsMobile()
const {
  searchText, showArchived, selectedTags, selectedCategories, selectedKeywords,
  tagOptions, categoryOptions, keywordOptions, pickedCount, isFiltering, filteredCards, clearFilters,
} = useCardFilters(() => cards, initialKeywords)

const filterOptions = computed(() => ({
  tagOptions: tagOptions.value,
  categoryOptions: categoryOptions.value,
  keywordOptions: keywordOptions.value,
}))
const emptyText = computed<string>(() => {
  if (isFiltering.value) return 'No cards match your filters.'
  return showArchived.value ? 'No archived cards here.' : 'No cards here yet.'
})

const sortValue = ref<SortValue>('createdAt:desc')
const showAddModal = ref(false)
const showFiltersDrawer = ref(false)
// Read from the store, so the open card shows changes made while it is open (e.g. background classification)
const openCardId = ref<string | null>(null)
const openCard = computed<Card | undefined>(() => (openCardId.value ? cardsStore.getCardById(openCardId.value) : undefined))
const selectedIds = ref<Set<string>>(new Set())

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

.card-list-page__find,
.card-list-page__drawer,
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

.card-list-page__empty {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--wa-space-s);
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-quiet);
}

@media (max-width: #{$bp-mobile}) {
  .card-list-page {
    padding: var(--wa-space-m);
  }

  .card-list-page__find {
    flex: 1;
    flex-wrap: nowrap;
  }

  .card-list-page__search {
    flex: 1;
    min-width: 0;
  }

  // Buttons grow to the touch target on phones (styles/layout.scss)
  .card-list-page__summary {
    min-height: var(--touch-target-size);
  }
}
</style>
