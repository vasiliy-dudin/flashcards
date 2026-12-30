<template>
  <!-- Keyed by tag, so filters and selection start fresh on every tag -->
  <CardListPage
    :key="tagName"
    :title="tagName"
    :cards="tagCards"
    add-card-deck-id=""
    :add-card-initial-tags="[tagName]"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { usePageTitle } from '../composables/usePageTitle'
import { useCardsStore } from '../stores/cards'
import type { Card } from '../types'
import { cardMatchesTags } from '../utils/card-filters'
import CardListPage from '../components/CardListPage.vue'

const route = useRoute()
const cardsStore = useCardsStore()

const tagName = computed<string>(() => {
  const name = route.params.name
  const raw = Array.isArray(name) ? name[0] : name
  return decodeURIComponent(raw)
})
usePageTitle(() => tagName.value)
const tagCards = computed<Card[]>(() => cardsStore.cards.filter(card => cardMatchesTags(card, [tagName.value])))
</script>
