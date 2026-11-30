<template>
  <wa-textarea :value="modelValue" :size="size" resize="vertical" @input="onInput" @change="onChange" />
</template>

<script setup lang="ts">
import WaTextarea from '@awesome.me/webawesome/dist/components/textarea/textarea.js'

const { size = 'm' } = defineProps<{
  modelValue: string
  size?: 's' | 'm'
}>()
const emit = defineEmits<{
  'update:modelValue': [value: string]
  /** Fired when the user commits the value (on blur), not on every keystroke. */
  change: [value: string]
}>()

function readValue(event: Event): string | null {
  const textarea = event.currentTarget
  return textarea instanceof WaTextarea ? textarea.value : null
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
