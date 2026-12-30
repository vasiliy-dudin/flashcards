<template>
  <p v-if="category === null" class="category-view__not-found">Category not found.</p>
  <CardListPage
    v-else
    :key="`${category}|${verb ?? ''}`"
    :title="category"
    :cards="categoryCards"
    add-card-deck-id=""
    :initial-keywords="verb === null ? [] : [verb]"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { usePageTitle } from '../composables/usePageTitle'
import { isWordCategory, type WordCategory } from '../../shared/categories'
import { VERB_QUERY_KEY } from '../router/paths'
import { useCardsStore } from '../stores/cards'
import type { Card } from '../types'
import CardListPage from '../components/CardListPage.vue'

const route = useRoute()
const cardsStore = useCardsStore()

// The router decodes the parameter; the key on the list resets its filters for every category and verb
const category = computed<WordCategory | null>(() => {
  const name = route.params.name
  const value = Array.isArray(name) ? name[0] : name
  return isWordCategory(value) ? value : null
})
usePageTitle(() => category.value ?? 'Category not found')
/** Verb from a sidebar verb link; the list starts filtered to it, and the filter can be changed there */
const verb = computed<string | null>(() => {
  const value = route.query[VERB_QUERY_KEY]
  return typeof value === 'string' ? value : null
})
const categoryCards = computed<Card[]>(() => {
  const current = category.value
  return current === null ? [] : cardsStore.cards.filter(card => card.categories.includes(current))
})
</script>

<style lang="scss" scoped>
.category-view__not-found {
  padding: var(--wa-space-xl);
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-quiet);
  font-style: italic;
}
</style>
