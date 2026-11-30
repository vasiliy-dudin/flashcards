<template>
  <wa-dropdown :size="size" :placement="placement" @wa-select="onSelect">
    <wa-button slot="trigger" :size="size" appearance="outlined" with-caret>{{ label }}</wa-button>
    <wa-dropdown-item v-if="options.length === 0" disabled>{{ emptyText }}</wa-dropdown-item>
    <wa-dropdown-item
      v-for="option in options"
      :key="option.value"
      type="checkbox"
      :value="option.value"
      :checked="modelValue.includes(option.value)"
    >{{ option.label }}</wa-dropdown-item>
  </wa-dropdown>
</template>

<script setup lang="ts" generic="T extends string">
import WaDropdownItem from '@awesome.me/webawesome/dist/components/dropdown-item/dropdown-item.js'
import { WaSelectEvent } from '@awesome.me/webawesome/dist/events/select.js'

export interface MultiSelectOption<V extends string> {
  value: V
  label: string
}

const { options, modelValue, size = 's', placement = 'bottom-start', emptyText = 'Nothing to choose' } = defineProps<{
  label: string
  options: MultiSelectOption<T>[]
  modelValue: T[]
  size?: 's' | 'm'
  placement?: 'bottom-start' | 'bottom-end'
  emptyText?: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: T[]] }>()

/** Toggles the picked option and keeps the menu open so several options can be picked in a row. */
function onSelect(event: Event): void {
  if (!(event instanceof WaSelectEvent)) return
  event.preventDefault()
  const item = event.detail.item
  if (!(item instanceof WaDropdownItem)) return
  const option = options.find(o => o.value === item.value)
  if (option === undefined) return
  const next = item.checked
    ? [...modelValue, option.value]
    : modelValue.filter(value => value !== option.value)
  emit('update:modelValue', next)
}
</script>
