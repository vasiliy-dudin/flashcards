<template>
  <wa-input :value="modelValue" :size="size" :autofocus.attr="autofocus ? '' : null" @input="onInput" @change="onChange">
    <span v-if="$slots.end" slot="end"><slot name="end" /></span>
  </wa-input>
</template>

<script setup lang="ts">
import WaInput from '@awesome.me/webawesome/dist/components/input/input.js'

const { size = 'm', autofocus = false } = defineProps<{
  modelValue: string
  size?: 's' | 'm'
  /** Set as an attribute (.attr): wa-dialog looks for it, while Vue would set only the property. */
  autofocus?: boolean
}>()
const emit = defineEmits<{
  'update:modelValue': [value: string]
  /** Fired when the user commits the value (blur or Enter), not on every keystroke. */
  change: [value: string]
}>()

function readValue(event: Event): string | null {
  const input = event.currentTarget
  return input instanceof WaInput ? input.value ?? '' : null
}

function onInput(event: Event): void {
  const value = readValue(event)
  if (value !== null) emit('update:modelValue', value)
}

function onChange(event: Event): void {
  const value = readValue(event)
  if (value !== null) emit('change', value)
}
</script>
