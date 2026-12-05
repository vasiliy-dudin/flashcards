<template>
  <span v-if="message" class="classification-warning" :title="message">
    <wa-icon name="triangle-exclamation" :label="`Classification failed: ${message}`" />
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useCardsStore } from '../stores/cards'

const { cardId } = defineProps<{ cardId: string }>()

const cardsStore = useCardsStore()
const message = computed<string | undefined>(() => cardsStore.classificationErrors.get(cardId))
</script>

<style lang="scss" scoped>
.classification-warning {
  display: inline-flex;
  align-items: center;
  color: var(--wa-color-warning-on-quiet);
}
</style>
