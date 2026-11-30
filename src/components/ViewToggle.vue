<template>
  <wa-radio-group
    class="wa-visually-hidden-label"
    label="View mode"
    orientation="horizontal"
    size="s"
    :value="modelValue"
    @change="onChange"
  >
    <wa-radio appearance="button" value="grid" title="Grid view">
      <wa-icon name="table-cells-large" label="Grid view" />
    </wa-radio>
    <wa-radio appearance="button" value="table" title="Table view">
      <wa-icon name="list" label="Table view" />
    </wa-radio>
  </wa-radio-group>
</template>

<script setup lang="ts">
import WaRadioGroup from '@awesome.me/webawesome/dist/components/radio-group/radio-group.js'
import { VIEW_MODES } from '../stores/ui'
import type { ViewMode } from '../stores/ui'

defineProps<{ modelValue: ViewMode }>()
const emit = defineEmits<{ 'update:modelValue': [value: ViewMode] }>()

/** Emits the picked view mode, ignoring values that are not a known mode. */
function onChange(event: Event): void {
  const group = event.currentTarget
  if (!(group instanceof WaRadioGroup)) return
  const mode = VIEW_MODES.find(m => m === group.value)
  if (mode !== undefined) emit('update:modelValue', mode)
}
</script>
