<template>
  <section class="settings-section">
    <h2 class="section-label settings-section__title">Review</h2>

    <SettingsSwitch
      label="Retire cards"
      hint="When this is enabled, a card that is remembered at or above the max interval will no longer be scheduled for review."
      :model-value="settings.retireCards"
      @update:model-value="settingsStore.updateSettings({ retireCards: $event })"
    />

    <SettingsSwitch
      class="settings-item"
      label="Review cards in reverse"
      hint="When this setting is on, cards will be reviewed from definition to word instead of word to definition."
      :model-value="settings.reviewInReverse"
      @update:model-value="settingsStore.updateSettings({ reviewInReverse: $event })"
    />

    <AppInput
      class="settings-item settings-item--number"
      label="Limit new cards per day"
      hint="Leave empty to review all due cards. Only applies to cards with interval = 1."
      type="number"
      min="1"
      step="1"
      placeholder="Unlimited"
      :model-value="settings.limitNewCardsPerDay === null ? '' : String(settings.limitNewCardsPerDay)"
      @change="onLimitChange"
    />
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useSettingsStore } from '../stores/settings'
import AppInput from './AppInput.vue'
import SettingsSwitch from './SettingsSwitch.vue'

const settingsStore = useSettingsStore()
const { settings } = storeToRefs(settingsStore)

/** Saves the daily limit; an empty field means no limit. */
function onLimitChange(raw: string): void {
  const limit = parseInt(raw, 10)
  settingsStore.updateSettings({ limitNewCardsPerDay: isNaN(limit) ? null : Math.max(1, limit) })
}
</script>
