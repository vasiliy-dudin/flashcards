<template>
  <wa-switch size="s" :checked="showArchived" @change="onChange">Archived</wa-switch>
</template>

<script setup lang="ts">
import WaSwitch from '@awesome.me/webawesome/dist/components/switch/switch.js'

const showArchived = defineModel<boolean>({ required: true })

/** Switches the list between active and archived cards. */
function onChange(event: Event): void {
  const control = event.currentTarget
  if (!(control instanceof WaSwitch)) return
  showArchived.value = control.checked
}
</script>
