<template>
  <p v-if="deck === undefined" class="deck-view__not-found">Deck not found.</p>
  <CardListPage v-else :key="deckId" :title="deck.name" :cards="deckCards" :add-card-deck-id="deckId" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { usePageTitle } from '../composables/usePageTitle'
import { useCardsStore } from '../stores/cards'
import { useDecksStore } from '../stores/decks'
import type { Card } from '../types'
import CardListPage from '../components/CardListPage.vue'

const route = useRoute()
const decksStore = useDecksStore()
const cardsStore = useCardsStore()

// Also the list's key, so filters and selection start fresh in every deck
const deckId = computed<string>(() => {
  const id = route.params.id
  return Array.isArray(id) ? id[0] : id
})
const deck = computed(() => decksStore.getDeckById(deckId.value))
usePageTitle(() => deck.value?.name ?? 'Deck not found')
const deckCards = computed<Card[]>(() => cardsStore.cards.filter(card => card.deckId === deckId.value))
</script>

<style lang="scss" scoped>
.deck-view__not-found {
  padding: var(--wa-space-xl);
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-quiet);
  font-style: italic;
}
</style>
