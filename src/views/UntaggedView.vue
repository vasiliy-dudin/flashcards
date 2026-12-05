<template>
  <CardListPage title="Untagged" :cards="untaggedCards" add-card-deck-id="" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useCardsStore } from '../stores/cards'
import type { Card } from '../types'
import CardListPage from '../components/CardListPage.vue'

const cardsStore = useCardsStore()

const untaggedCards = computed<Card[]>(() => cardsStore.cards.filter(card => card.tags.length === 0))
</script>
