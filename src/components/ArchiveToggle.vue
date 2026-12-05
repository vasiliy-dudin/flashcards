<template>
  <wa-radio-group
    class="wa-visually-hidden-label"
    label="Cards to show"
    orientation="horizontal"
    size="s"
    :value="showArchived ? ARCHIVED : ACTIVE"
    @change="onChange"
  >
    <wa-radio appearance="button" :value="ACTIVE">Active</wa-radio>
    <wa-radio appearance="button" :value="ARCHIVED">Archived</wa-radio>
  </wa-radio-group>
</template>

<script setup lang="ts">
import WaRadioGroup from '@awesome.me/webawesome/dist/components/radio-group/radio-group.js'

const ACTIVE = 'active'
const ARCHIVED = 'archived'

const showArchived = defineModel<boolean>({ required: true })

/** Switches the list between active and archived cards. */
function onChange(event: Event): void {
  const group = event.currentTarget
  if (!(group instanceof WaRadioGroup)) return
  showArchived.value = group.value === ARCHIVED
}
</script>
