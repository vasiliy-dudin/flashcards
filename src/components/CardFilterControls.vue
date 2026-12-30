<template>
  <div class="card-filter-controls" role="group" aria-label="Filters">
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
</template>

<script setup lang="ts">
import type { CategoryFilterValue } from '../utils/card-filters'
import MultiSelectDropdown, { type MultiSelectOption } from './MultiSelectDropdown.vue'

defineProps<{
  tagOptions: MultiSelectOption<string>[]
  categoryOptions: MultiSelectOption<CategoryFilterValue>[]
  keywordOptions: MultiSelectOption<string>[]
}>()
const selectedTags = defineModel<string[]>('selectedTags', { required: true })
const selectedCategories = defineModel<CategoryFilterValue[]>('selectedCategories', { required: true })
const selectedKeywords = defineModel<string[]>('selectedKeywords', { required: true })

function filterLabel(name: string, selected: readonly string[]): string {
  return selected.length > 0 ? `${name} (${selected.length})` : name
}
</script>

<style lang="scss" scoped>
.card-filter-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--wa-space-s);
}
</style>
