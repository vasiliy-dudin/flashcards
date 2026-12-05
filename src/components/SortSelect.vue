<template>
  <wa-dropdown size="s" placement="bottom-end" @wa-select="onSelect">
    <wa-button slot="trigger" size="s" appearance="outlined" with-caret>
      <wa-icon slot="start" name="arrow-down-wide-short" label="Sort and group" />{{ triggerLabel }}
    </wa-button>
    <wa-dropdown-item
      v-for="option in SORT_OPTIONS"
      :key="option.value"
      type="checkbox"
      :value="option.value"
      :checked="sortValue === option.value"
    >{{ option.label }}</wa-dropdown-item>
    <wa-divider />
    <wa-dropdown-item type="checkbox" :value="GROUP_BY_VERB_ITEM" :checked="groupBy === 'verb'">Group by verb</wa-dropdown-item>
  </wa-dropdown>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import WaDropdownItem from '@awesome.me/webawesome/dist/components/dropdown-item/dropdown-item.js'
import { WaSelectEvent } from '@awesome.me/webawesome/dist/events/select.js'
import type { SortValue } from '../types'
import type { CardGrouping } from '../stores/ui'
import type { SelectOption } from './AppSelect.vue'

const SORT_OPTIONS: SelectOption<SortValue>[] = [
  { value: 'createdAt:desc', label: 'Newest first' },
  { value: 'createdAt:asc', label: 'Oldest first' },
  { value: 'word:asc', label: 'Word A→Z' },
  { value: 'word:desc', label: 'Word Z→A' },
  { value: 'dueDate:asc', label: 'Due date ↑' },
  { value: 'interval:asc', label: 'Interval ↑' },
]
const GROUP_BY_VERB_ITEM = 'group-by-verb'

const sortValue = defineModel<SortValue>('sortValue', { required: true })
const groupBy = defineModel<CardGrouping>('groupBy', { required: true })

// Grouping changes the list as much as the order does, so the button shows it too
const triggerLabel = computed<string>(() => {
  const sortLabel = SORT_OPTIONS.find(option => option.value === sortValue.value)?.label ?? ''
  return groupBy.value === 'verb' ? `${sortLabel} · by verb` : sortLabel
})

/** Applies the picked sort order, or toggles grouping by verb. */
function onSelect(event: Event): void {
  if (!(event instanceof WaSelectEvent)) return
  const item = event.detail.item
  if (!(item instanceof WaDropdownItem)) return
  if (item.value === GROUP_BY_VERB_ITEM) {
    groupBy.value = item.checked ? 'verb' : 'none'
    return
  }
  const option = SORT_OPTIONS.find(o => o.value === item.value)
  if (option === undefined) return
  // The item toggles itself, but a sort order cannot be switched off by picking it again
  item.checked = true
  sortValue.value = option.value
}
</script>
