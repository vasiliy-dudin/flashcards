<template>
  <AppSelect
    label="Sort order"
    :options="SORT_OPTIONS"
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
import type { SortValue } from '../types'
import AppSelect from './AppSelect.vue'
import type { SelectOption } from './AppSelect.vue'

const SORT_OPTIONS: SelectOption<SortValue>[] = [
  { value: 'createdAt:desc', label: 'Newest first' },
  { value: 'createdAt:asc', label: 'Oldest first' },
  { value: 'word:asc', label: 'Word A→Z' },
  { value: 'word:desc', label: 'Word Z→A' },
  { value: 'dueDate:asc', label: 'Due date ↑' },
  { value: 'interval:asc', label: 'Interval ↑' },
]

defineProps<{ modelValue: SortValue }>()
const emit = defineEmits<{ 'update:modelValue': [value: SortValue] }>()
</script>
