<template>
  <wa-button
    :variant="active ? 'brand' : variant"
    :appearance="appearance"
    :size="size"
    :type="type"
    :disabled="disabled"
  >
    <slot />
  </wa-button>
</template>

<script setup lang="ts">
// Thin wrapper over wa-button: the defaults (neutral, outlined) are the app's standard button,
// so call sites only spell out the exceptions.
const {
  variant = 'neutral',
  appearance = 'outlined',
  size = 'm',
  type = 'button',
} = defineProps<{
  variant?: 'neutral' | 'brand' | 'success' | 'danger'
  appearance?: 'accent' | 'filled' | 'outlined' | 'filled-outlined' | 'plain'
  size?: 's' | 'm' | 'l'
  /** Highlights a toggle button that is currently on. */
  active?: boolean
  type?: 'button' | 'submit' | 'reset'
  disabled?: boolean
}>()
</script>
