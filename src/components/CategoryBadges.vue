<template>
  <wa-tag
    v-for="category in shownCategories"
    :key="category"
    class="category-badge"
    variant="brand"
    size="s"
    pill
  >{{ category }}</wa-tag>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { DEFAULT_CATEGORY, type WordCategory } from '../../shared/categories'

const { categories, hideDefault = false } = defineProps<{
  categories: readonly WordCategory[]
  /** In dense lists General would sit on most cards, so there its absence says the same */
  hideDefault?: boolean
}>()

const shownCategories = computed<WordCategory[]>(() =>
  categories.filter(category => !(hideDefault && category === DEFAULT_CATEGORY)),
)
</script>
