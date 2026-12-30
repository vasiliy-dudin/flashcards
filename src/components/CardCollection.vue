<template>
  <template v-if="groups === null">
    <CardGrid v-if="viewMode === 'grid'" v-model:selectedIds="selectedIds" :cards="cards" @open="emit('open', $event)" />
    <CardTable v-else v-model:selectedIds="selectedIds" :cards="cards" @open="emit('open', $event)" />
  </template>
  <template v-else>
    <section v-for="group in groups" :key="group.key" class="card-collection__group">
      <h2 class="section-label">{{ group.label }} · {{ group.cards.length }}</h2>
      <CardGrid v-if="viewMode === 'grid'" v-model:selectedIds="selectedIds" :cards="group.cards" @open="emit('open', $event)" />
      <CardTable v-else v-model:selectedIds="selectedIds" :cards="group.cards" @open="emit('open', $event)" />
    </section>
  </template>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { CardGrouping } from '../stores/ui'
import type { Card, ViewMode } from '../types'
import { groupCardsByVerb, type CardGroup } from '../utils/card-groups'
import CardGrid from './CardGrid.vue'
import CardTable from './CardTable.vue'

const { cards, viewMode, groupBy } = defineProps<{
  /** Already filtered and sorted; groups keep this order inside */
  cards: Card[]
  viewMode: ViewMode
  groupBy: CardGrouping
}>()
const emit = defineEmits<{ open: [card: Card] }>()
const selectedIds = defineModel<Set<string>>('selectedIds', { required: true })

/** null when the list is not split into sections */
const groups = computed<CardGroup[] | null>(() => (groupBy === 'verb' ? groupCardsByVerb(cards) : null))
</script>

<style lang="scss" scoped>
.card-collection__group {
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-xs);
}
</style>
