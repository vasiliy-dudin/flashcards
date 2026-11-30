<template>
  <wa-select
    class="wa-visually-hidden-label"
    :label="label"
    :value="modelValue"
    :size="size"
    @change="onChange"
  >
    <wa-option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</wa-option>
  </wa-select>
</template>

<script setup lang="ts" generic="T extends string">
import WaSelect from '@awesome.me/webawesome/dist/components/select/select.js'

export interface SelectOption<V extends string> {
  value: V
  label: string
}

const { options, size = 's' } = defineProps<{
  modelValue: T
  /** Read by screen readers; visually hidden because toolbar selects are self-explanatory. */
  label: string
  options: SelectOption<T>[]
  size?: 's' | 'm'
}>()
const emit = defineEmits<{ 'update:modelValue': [value: T] }>()

/** Emits the picked option's value, typed as one of the known options. */
function onChange(event: Event): void {
  const select = event.currentTarget
  if (!(select instanceof WaSelect)) return
  const option = options.find(o => o.value === select.value)
  if (option !== undefined) emit('update:modelValue', option.value)
}
</script>
