<template>
  <main class="settings-view">
    <h2 class="settings-view__title">Settings</h2>
    <p class="settings-sync-meta">Algorithm, review and AI settings are shared by all your devices.</p>
    <p v-if="sharedSettingsError" class="settings-sync-meta settings-sync-meta--error">
      Could not save settings: {{ sharedSettingsError }}
    </p>

    <section class="settings-section">
      <h3 class="section-label settings-section__title">Appearance</h3>

      <div class="settings-field">
        <p class="settings-toggle-field__name">Theme</p>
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
      <h3 class="section-label settings-section__title">Algorithm</h3>

      <AppInput
        class="settings-item--number"
        label="Target retention rate"
        hint="Probability of recall at each review (0.5–0.99). Higher = more frequent reviews."
        type="number"
        min="0.5"
        max="0.99"
        step="0.01"
        :model-value="String(settings.fsrsTargetRetention)"
        @change="onFsrsRetentionChange"
      />

      <div class="settings-item">
        <AppTextarea
          label="Parameters"
          hint="21 space-separated values. Changing these affects how intervals are calculated."
          :rows="3"
          :model-value="settings.fsrsParameters.join(' ')"
          @change="onFsrsParametersChange"
        />
        <p v-if="fsrsParametersError" class="settings-sync-meta settings-sync-meta--error">{{ fsrsParametersError }}</p>
      </div>

      <AppInput
        class="settings-item settings-item--number"
        label="Max interval"
        hint="Maximum days between reviews"
        type="number"
        min="1"
        max="3650"
        step="1"
        :model-value="String(settings.maxIntervalDays)"
        @change="onMaxIntervalChange"
      >
        <template #end>days</template>
      </AppInput>

      <div class="settings-toggle-field settings-item">
        <div>
          <p class="settings-toggle-field__name">Apply fuzzing</p>
          <p class="settings-toggle-field__desc">When enabled, this adds some random variation to due dates to prevent cards from sticking together.</p>
        </div>
        <wa-switch
          class="wa-visually-hidden-label"
          :checked="settings.applyFuzzing"
          @change="onSwitchChange('applyFuzzing', $event)"
        >Apply fuzzing</wa-switch>
      </div>
    </section>

    <section class="settings-section">
      <h3 class="section-label settings-section__title">Review</h3>

      <div class="settings-toggle-field">
        <div>
          <p class="settings-toggle-field__name">Retire cards</p>
          <p class="settings-toggle-field__desc">When this is enabled, a card that is remembered at or above the max interval will no longer be scheduled for review.</p>
        </div>
        <wa-switch
          class="wa-visually-hidden-label"
          :checked="settings.retireCards"
          @change="onSwitchChange('retireCards', $event)"
        >Retire cards</wa-switch>
      </div>

      <div class="settings-toggle-field settings-item">
        <div>
          <p class="settings-toggle-field__name">Review cards in reverse</p>
          <p class="settings-toggle-field__desc">When this setting is on, cards will be reviewed from definition to word instead of word to definition.</p>
        </div>
        <wa-switch
          class="wa-visually-hidden-label"
          :checked="settings.reviewInReverse"
          @change="onSwitchChange('reviewInReverse', $event)"
        >Review cards in reverse</wa-switch>
      </div>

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

    <section class="settings-section">
      <h3 class="section-label settings-section__title">AI generation</h3>

      <AppTextarea
        label="Custom prompt"
        hint="Additional instructions appended to the AI prompt when generating card content. Leave blank to use the default."
        :rows="5"
        placeholder="e.g. Focus on formal British English usage. Avoid slang."
        :model-value="settings.aiPrompt"
        @change="update('aiPrompt', $event)"
      />
    </section>

    <section class="settings-section">
      <h3 class="section-label settings-section__title">Data</h3>

      <div class="settings-field">
        <div>
          <p class="settings-toggle-field__name">Export backup</p>
          <p class="settings-toggle-field__desc">Download a ZIP file containing all cards, decks, audio files, and settings.</p>
        </div>
        <AppButton class="settings__import-btn" :disabled="backupInProgress" @click="handleExportBackup">
          {{ backupInProgress ? 'Exporting…' : 'Export…' }}
        </AppButton>
      </div>
      <p v-if="backupError" class="settings-sync-meta settings-sync-meta--error">{{ backupError }}</p>

      <div class="settings-field settings-item">
        <div>
          <p class="settings-toggle-field__name">Restore from backup</p>
          <p class="settings-toggle-field__desc">Replace all data with the contents of a previously exported backup ZIP. This cannot be undone.</p>
        </div>
        <input
          ref="restoreFileInput"
          type="file"
          accept=".zip"
          class="settings-file-input"
          @change="handleRestoreFileSelected"
        />
        <AppButton class="settings__import-btn" :disabled="restoreInProgress" @click="restoreFileInput?.click()">
          {{ restoreInProgress ? 'Restoring…' : 'Restore…' }}
        </AppButton>
      </div>
      <p v-if="restoreError" class="settings-sync-meta settings-sync-meta--error">{{ restoreError }}</p>
    </section>

    <section class="settings-section">
      <h3 class="section-label settings-section__title">Offline</h3>

      <div class="settings-field">
        <div>
          <p class="settings-toggle-field__name">Download for offline</p>
          <p class="settings-toggle-field__desc">Saves all cards, decks, and audio to your device so the app works without an internet connection.</p>
        </div>
        <AppButton
          class="settings__import-btn"
          :disabled="syncInProgress || !isOnline"
          @click="startSync"
        >{{ syncButtonLabel }}</AppButton>
      </div>

      <p v-if="lastSynced" class="settings-sync-meta">
        Last synced: {{ formatSyncDate(lastSynced) }}
      </p>
      <p v-if="pendingCount > 0" class="settings-sync-meta settings-sync-meta--pending">
        {{ pendingCount }} pending review{{ pendingCount === 1 ? '' : 's' }} queued for upload
      </p>
      <p v-if="syncAudioMissed > 0" class="settings-sync-meta settings-sync-meta--pending">
        {{ syncAudioMissed }} audio file{{ syncAudioMissed === 1 ? '' : 's' }} could not be downloaded
      </p>
      <p v-if="syncError" class="settings-sync-meta settings-sync-meta--error">{{ syncError }}</p>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import WaRadioGroup from '@awesome.me/webawesome/dist/components/radio-group/radio-group.js'
import WaSwitch from '@awesome.me/webawesome/dist/components/switch/switch.js'
import { useSettingsStore } from '../stores/settings'
import { useCardsStore } from '../stores/cards'
import { useDecksStore } from '../stores/decks'
import { useTagsStore } from '../stores/tags'
import { fetchAllCards } from '../api/cards'
import { fetchAllDecks } from '../api/decks'
import { fetchAllTags } from '../api/tags'
import type { SettingsConfig } from '../types'
import { DEFAULT_SETTINGS, THEMES } from '../types'
import { downloadBackup, restoreFromBackup } from '../api/backup'
import AppButton from '../components/AppButton.vue'
import AppInput from '../components/AppInput.vue'
import AppTextarea from '../components/AppTextarea.vue'
import { useOnline } from '../composables/useOnline'
import { downloadAll, LAST_SYNCED_KEY } from '../lib/sync'
import { loadPendingReviews } from '../lib/offline-store'

const settingsStore = useSettingsStore()
const cardsStore = useCardsStore()
const decksStore = useDecksStore()
const tagsStore = useTagsStore()
const { settings, sharedSettingsError } = storeToRefs(settingsStore)
const { isOnline } = useOnline()

const backupInProgress = ref(false)
const backupError = ref<string | null>(null)
const restoreInProgress = ref(false)
const restoreError = ref<string | null>(null)
const restoreFileInput = ref<HTMLInputElement | null>(null)
const syncInProgress = ref(false)
const syncAudioDone = ref(0)
const syncAudioTotal = ref(0)
const syncError = ref<string | null>(null)
const syncAudioMissed = ref(0)
const lastSynced = ref<string | null>(localStorage.getItem(LAST_SYNCED_KEY))
const pendingCount = ref(0)

const syncButtonLabel = computed<string>(() => {
  if (!syncInProgress.value) return 'Sync now'
  if (syncAudioTotal.value === 0) return 'Syncing…'
  return `Audio ${syncAudioDone.value} / ${syncAudioTotal.value}`
})

onMounted(async () => {
  const reviews = await loadPendingReviews()
  pendingCount.value = reviews.length
})

async function startSync(): Promise<void> {
  syncInProgress.value = true
  syncAudioDone.value = 0
  syncAudioTotal.value = 0
  syncError.value = null
  syncAudioMissed.value = 0
  try {
    const result = await downloadAll((done, total) => {
      syncAudioDone.value = done
      syncAudioTotal.value = total
    })
    syncAudioMissed.value = result.audioMissed
    lastSynced.value = localStorage.getItem(LAST_SYNCED_KEY)
    pendingCount.value = (await loadPendingReviews()).length
  } catch (err) {
    syncError.value = err instanceof Error ? err.message : 'Sync failed. Please try again.'
    console.error('[SettingsView] Sync failed:', err)
  } finally {
    syncInProgress.value = false
  }
}

async function handleExportBackup(): Promise<void> {
  backupInProgress.value = true
  backupError.value = null
  try {
    await downloadBackup(settings.value)
  } catch (err) {
    backupError.value = err instanceof Error ? err.message : 'Export failed. Please try again.'
    console.error('[SettingsView] Backup export failed:', err)
  } finally {
    backupInProgress.value = false
  }
}

async function handleRestoreFileSelected(event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  if (!window.confirm('This will replace all your cards, decks, and audio. This cannot be undone. Continue?')) {
    if (restoreFileInput.value) restoreFileInput.value.value = ''
    return
  }
  restoreInProgress.value = true
  restoreError.value = null
  try {
    const restoredSettings = await restoreFromBackup(file)
    settingsStore.updateSettings(restoredSettings)
    localStorage.removeItem(LAST_SYNCED_KEY)
    await downloadAll()
    lastSynced.value = localStorage.getItem(LAST_SYNCED_KEY)
    const [freshCards, freshDecks, freshTags] = await Promise.all([
      fetchAllCards(), fetchAllDecks(), fetchAllTags(),
    ])
    cardsStore.setCards(freshCards)
    decksStore.setDecks(freshDecks)
    tagsStore.setTags(freshTags)
  } catch (err) {
    restoreError.value = err instanceof Error ? err.message : 'Restore failed. Please try again.'
    console.error('[SettingsView] Restore failed:', err)
  } finally {
    restoreInProgress.value = false
    if (restoreFileInput.value) restoreFileInput.value.value = ''
  }
}

function formatSyncDate(iso: string): string {
  return new Date(iso).toLocaleString()
}

function update<K extends keyof SettingsConfig>(key: K, value: SettingsConfig[K]): void {
  settingsStore.updateSettings({ [key]: value } as Pick<SettingsConfig, K>)
}

type SwitchSettingKey = 'applyFuzzing' | 'retireCards' | 'reviewInReverse'

function onSwitchChange(key: SwitchSettingKey, event: Event): void {
  const control = event.currentTarget
  if (control instanceof WaSwitch) update(key, control.checked)
}

/** Saves the picked theme, ignoring values that are not a known theme. */
function onThemeChange(event: Event): void {
  const group = event.currentTarget
  if (!(group instanceof WaRadioGroup)) return
  const theme = THEMES.find(t => t === group.value)
  if (theme !== undefined) update('theme', theme)
}

function onLimitChange(raw: string): void {
  const parsed = parseInt(raw, 10)
  update('limitNewCardsPerDay', isNaN(parsed) || raw.trim() === '' ? null : Math.max(1, parsed))
}

function onMaxIntervalChange(raw: string): void {
  const v = parseInt(raw, 10)
  if (!isNaN(v)) update('maxIntervalDays', v)
}

const EXPECTED_PARAMETER_COUNT = DEFAULT_SETTINGS.fsrsParameters.length
const fsrsParametersError = ref<string | null>(null)

function onFsrsRetentionChange(raw: string): void {
  const v = parseFloat(raw)
  if (!isNaN(v)) update('fsrsTargetRetention', Math.min(0.99, Math.max(0.5, v)))
}

function onFsrsParametersChange(raw: string): void {
  const parts = raw.trim().split(/[\s,]+/).map(Number).filter(n => !isNaN(n))
  if (parts.length === EXPECTED_PARAMETER_COUNT) {
    fsrsParametersError.value = null
    update('fsrsParameters', parts)
  } else {
    fsrsParametersError.value = `Expected ${EXPECTED_PARAMETER_COUNT} values, got ${parts.length}.`
  }
}
</script>

<style lang="scss" scoped>
.settings-view {
  // Wide enough for four-digit values plus the field's own padding and suffix.
  --settings-number-input-width: 12rem;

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

.settings-section {
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-m);
  border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  border-radius: var(--wa-border-radius-l);
  padding: var(--wa-space-l);
}

.settings-section__title {
  margin-bottom: var(--wa-space-2xs);
}

.settings-field {
  display: flex;
  align-items: center;
  gap: var(--wa-space-m);
  justify-content: space-between;
}

// Separates an item from the one above it inside a section.
.settings-item {
  border-top: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  padding-top: var(--wa-space-m);
}

.settings-item--number::part(input-wrapper) {
  max-inline-size: var(--settings-number-input-width);
}

.settings-toggle-field {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--wa-space-l);
}

// Label and description match wa-input's label and hint, so switch rows read like the fields.
.settings-toggle-field__name {
  font-size: var(--wa-font-size-m);
  font-weight: var(--wa-form-control-label-font-weight);
  line-height: var(--wa-form-control-label-line-height);
  color: var(--wa-form-control-label-color);
  margin-bottom: var(--wa-space-xs);
}

.settings-toggle-field__desc {
  font-size: var(--wa-font-size-smaller);
  font-weight: var(--wa-form-control-hint-font-weight);
  line-height: var(--wa-form-control-hint-line-height);
  color: var(--wa-form-control-hint-color);
  // Keeps descriptions at a readable line length next to their control.
  max-width: 60ch;
}

.settings__import-btn {
  flex-shrink: 0;
  white-space: nowrap;
}

.settings-file-input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
  width: 0;
  height: 0;
}

.settings-sync-meta {
  font-size: var(--wa-font-size-2xs);
  color: var(--wa-color-text-quiet);

  &--pending {
    color: var(--wa-color-warning-on-quiet);
  }

  &--error {
    color: var(--wa-color-danger-on-quiet);
  }
}
</style>
