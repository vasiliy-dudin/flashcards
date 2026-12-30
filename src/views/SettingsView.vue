<template>
  <div class="settings-view">
    <h1 class="settings-view__title">Settings</h1>
    <p class="settings-note">Algorithm, review and AI settings are shared by all your devices.</p>
    <p v-if="sharedSettingsError" class="settings-note settings-note--error">
      Could not save settings: {{ sharedSettingsError }}
    </p>

    <SettingsReview />

    <section class="settings-section">
      <h2 class="section-label settings-section__title">Appearance</h2>

      <div class="settings-field">
        <p class="settings-label">Theme</p>
        <wa-radio-group
          class="wa-visually-hidden-label"
          label="Theme"
          orientation="horizontal"
          size="m"
          :value="settings.theme"
          @change="onThemeChange"
        >
          <wa-radio appearance="button" value="dark">Dark</wa-radio>
          <wa-radio appearance="button" value="light">Light</wa-radio>
        </wa-radio-group>
      </div>
    </section>

    <section class="settings-section">
      <h2 class="section-label settings-section__title">AI generation</h2>

      <AppTextarea
        label="Custom prompt"
        hint="Additional instructions appended to the AI prompt when generating card content. Leave blank to use the default."
        :rows="5"
        placeholder="e.g. Focus on formal British English usage. Avoid slang."
        :model-value="settings.aiPrompt"
        @change="settingsStore.updateSettings({ aiPrompt: $event })"
      />
    </section>

    <SettingsAlgorithm />
    <SettingsData v-model:last-synced="lastSynced" />
    <SettingsOffline v-model:last-synced="lastSynced" />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { storeToRefs } from 'pinia'
import WaRadioGroup from '@awesome.me/webawesome/dist/components/radio-group/radio-group.js'
import AppTextarea from '../components/AppTextarea.vue'
import SettingsAlgorithm from '../components/SettingsAlgorithm.vue'
import SettingsData from '../components/SettingsData.vue'
import SettingsOffline from '../components/SettingsOffline.vue'
import SettingsReview from '../components/SettingsReview.vue'
import { usePageTitle } from '../composables/usePageTitle'
import { LAST_SYNCED_KEY } from '../lib/sync'
import { useSettingsStore } from '../stores/settings'
import { THEMES } from '../types'

const settingsStore = useSettingsStore()
const { settings, sharedSettingsError } = storeToRefs(settingsStore)
usePageTitle(() => 'Settings')

/** Shared by Data and Offline: both a restore and a sync change it */
const lastSynced = ref<string | null>(localStorage.getItem(LAST_SYNCED_KEY))

/** Saves the picked theme, ignoring values that are not a known theme. */
function onThemeChange(event: Event): void {
  const group = event.currentTarget
  if (!(group instanceof WaRadioGroup)) return
  const theme = THEMES.find(t => t === group.value)
  if (theme !== undefined) settingsStore.updateSettings({ theme })
}
</script>

<style lang="scss" scoped>
.settings-view {
  padding: var(--wa-space-xl);
  max-width: var(--content-max-width);
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-xl);
}

.settings-view__title {
  font-size: var(--wa-font-size-xl);
  font-weight: var(--wa-font-weight-bold);
}
</style>
