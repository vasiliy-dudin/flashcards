<template>
  <section class="settings-section">
    <h2 class="section-label settings-section__title">Data</h2>

    <div class="settings-field">
      <div>
        <p class="settings-label">Export backup</p>
        <p class="settings-hint">Download a ZIP file containing all cards, decks, audio files, and settings.</p>
      </div>
      <AppButton class="settings-field__button" :disabled="backupInProgress" @click="handleExportBackup">
        {{ backupInProgress ? 'Exporting…' : 'Export…' }}
      </AppButton>
    </div>
    <p v-if="backupError" class="settings-note settings-note--error">{{ backupError }}</p>

    <div class="settings-field settings-item">
      <div>
        <p class="settings-label">Restore from backup</p>
        <p class="settings-hint">Replace all data with the contents of a previously exported backup ZIP. This cannot be undone.</p>
      </div>
      <input
        ref="restoreFileInput"
        type="file"
        accept=".zip"
        class="settings-file-input"
        @change="handleRestoreFileSelected"
      />
      <AppButton class="settings-field__button" :disabled="restoreInProgress" @click="restoreFileInput?.click()">
        {{ restoreInProgress ? 'Restoring…' : 'Restore…' }}
      </AppButton>
    </div>
    <p v-if="restoreError" class="settings-note settings-note--error">{{ restoreError }}</p>
  </section>
  <ConfirmDialog
    v-if="restoreFile !== null"
    label="Restore from backup?"
    confirm-label="Restore"
    @confirm="handleRestoreConfirmed(restoreFile)"
    @cancel="clearRestoreFile"
  >All your cards, decks and audio will be replaced with the contents of {{ restoreFile.name }}. This cannot be undone.</ConfirmDialog>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { downloadBackup, restoreFromBackup } from '../api/backup'
import { fetchAllCards } from '../api/cards'
import { fetchAllDecks } from '../api/decks'
import { fetchAllTags } from '../api/tags'
import { downloadAll, LAST_SYNCED_KEY } from '../lib/sync'
import { useCardsStore } from '../stores/cards'
import { useDecksStore } from '../stores/decks'
import { useSettingsStore } from '../stores/settings'
import { useTagsStore } from '../stores/tags'
import AppButton from './AppButton.vue'
import ConfirmDialog from './ConfirmDialog.vue'

/** A restore also downloads the restored data for offline use */
const lastSynced = defineModel<string | null>('lastSynced', { required: true })

const settingsStore = useSettingsStore()
const cardsStore = useCardsStore()
const decksStore = useDecksStore()
const tagsStore = useTagsStore()

const backupInProgress = ref(false)
const backupError = ref<string | null>(null)
const restoreInProgress = ref(false)
const restoreError = ref<string | null>(null)
/** Backup picked by the user, waiting for confirmation */
const restoreFile = ref<File | null>(null)
const restoreFileInput = ref<HTMLInputElement | null>(null)

async function handleExportBackup(): Promise<void> {
  backupInProgress.value = true
  backupError.value = null
  try {
    await downloadBackup(settingsStore.settings)
  } catch (err) {
    backupError.value = err instanceof Error ? err.message : 'Export failed. Please try again.'
    console.error('[SettingsData] Backup export failed:', err)
  } finally {
    backupInProgress.value = false
  }
}

function handleRestoreFileSelected(event: Event): void {
  restoreFile.value = (event.target as HTMLInputElement).files?.[0] ?? null
}

// The input is emptied too, or picking the same file again would not fire a change event
function clearRestoreFile(): void {
  restoreFile.value = null
  if (restoreFileInput.value) restoreFileInput.value.value = ''
}

async function handleRestoreConfirmed(file: File): Promise<void> {
  clearRestoreFile()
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
    console.error('[SettingsData] Restore failed:', err)
  } finally {
    restoreInProgress.value = false
  }
}
</script>

<style lang="scss" scoped>
.settings-file-input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
  width: 0;
  height: 0;
}
</style>
