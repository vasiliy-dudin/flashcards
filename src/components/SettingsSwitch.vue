<template>
  <div class="settings-switch">
    <div>
      <p class="settings-label">{{ label }}</p>
      <p class="settings-hint">{{ hint }}</p>
    </div>
    <wa-switch class="wa-visually-hidden-label" :checked="modelValue" @change="onChange">{{ label }}</wa-switch>
  </div>
</template>

<script setup lang="ts">
import WaSwitch from '@awesome.me/webawesome/dist/components/switch/switch.js'

defineProps<{ modelValue: boolean; label: string; hint: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

function onChange(event: Event): void {
  const control = event.currentTarget
  if (control instanceof WaSwitch) emit('update:modelValue', control.checked)
}
</script>

<style lang="scss" scoped>
.settings-switch {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--wa-space-l);
}
</style>
