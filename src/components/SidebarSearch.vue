<template>
  <div class="sidebar-search" @focusout="onSearchFocusOut">
    <SearchInput v-model="searchQuery" class="sidebar-search__input" placeholder="Search cards…" />
    <ul v-if="searchResults.length > 0" class="sidebar-search__results">
      <li v-for="card in searchResults" :key="card.id">
        <button class="sidebar-search__result" @click="selectResult(card)">
          <span class="sidebar-search__result-word">{{ card.word }}</span>
          <span class="sidebar-search__result-deck">{{ deckNameById.get(card.deckId) ?? '' }}</span>
        </button>
      </li>
    </ul>
    <CardDetailModal v-if="openCard" :model-value="true" :card="openCard" @update:model-value="openCardId = null" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useCardsStore } from '../stores/cards'
import { useDecksStore } from '../stores/decks'
import type { Card } from '../types'
import CardDetailModal from './CardDetailModal.vue'
import SearchInput from './SearchInput.vue'

const MAX_SEARCH_RESULTS = 10

const cardsStore = useCardsStore()
const decksStore = useDecksStore()

const searchQuery = ref('')
// Read from the store, so the open card shows changes made while it is open
const openCardId = ref<string | null>(null)
const openCard = computed<Card | undefined>(() => (openCardId.value ? cardsStore.getCardById(openCardId.value) : undefined))

const deckNameById = computed(() => new Map(decksStore.decks.map(deck => [deck.id, deck.name])))

const searchResults = computed<Card[]>(() => {
  const query = searchQuery.value.trim().toLowerCase()
  if (!query) return []
  return cardsStore.cards
    .filter(card => card.word.toLowerCase().includes(query) || card.definition.toLowerCase().includes(query))
    .slice(0, MAX_SEARCH_RESULTS)
})

function selectResult(card: Card): void {
  openCardId.value = card.id
  searchQuery.value = ''
}

function onSearchFocusOut(event: FocusEvent): void {
  const container = event.currentTarget as HTMLElement
  const related = event.relatedTarget as Node | null
  if (!related || !container.contains(related)) {
    searchQuery.value = ''
  }
}
</script>

<style lang="scss" scoped>
.sidebar-search {
  position: relative;
  padding: var(--wa-space-s) var(--wa-space-s) var(--wa-space-xs);
}

// Without an explicit width the input keeps its ~194px intrinsic size and overflows
// the sidebar as soon as a vertical scrollbar takes space from it
.sidebar-search__input {
  width: 100%;
}

.sidebar-search__results {
  position: absolute;
  top: 100%;
  left: var(--wa-space-s);
  right: var(--wa-space-s);
  z-index: var(--z-index-dropdown);
  background-color: var(--wa-color-surface-default);
  border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  border-radius: var(--wa-border-radius-m);
  box-shadow: var(--wa-shadow-m);
  list-style: none;
  // Room for about seven results before the list scrolls.
  max-height: 17.5rem;
  overflow-y: auto;
}

.sidebar-search__result {
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-3xs);
  width: 100%;
  text-align: left;
  padding: var(--wa-space-xs) var(--wa-space-s);
  background: transparent;
  border: none;
  cursor: pointer;
  transition: background-color var(--wa-transition-normal) var(--wa-transition-easing);
  &:hover { background-color: var(--wa-color-neutral-fill-quiet); }
}

.sidebar-search__result-word {
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-normal);
}

.sidebar-search__result-deck {
  font-size: var(--wa-font-size-2xs);
  color: var(--wa-color-text-quiet);
}
</style>
