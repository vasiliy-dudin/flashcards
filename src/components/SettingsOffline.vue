<template>
  <section class="settings-section">
    <h2 class="section-label settings-section__title">Offline</h2>

    <div class="settings-field">
      <div>
        <p class="settings-label">Download for offline</p>
        <p class="settings-hint">Saves all cards, decks, and audio to your device so the app works without an internet connection.</p>
      </div>
      <AppButton
        class="settings-field__button"
        :disabled="syncInProgress || !isOnline"
        @click="startSync"
      >{{ syncButtonLabel }}</AppButton>
    </div>

    <p v-if="lastSynced" class="settings-note">
      Last synced: {{ formatSyncDate(lastSynced) }}
    </p>
    <p v-if="pendingCount > 0" class="settings-note settings-note--pending">
      {{ pendingCount }} pending review{{ pendingCount === 1 ? '' : 's' }} queued for upload
    </p>
    <p v-if="syncAudioMissed > 0" class="settings-note settings-note--pending">
      {{ syncAudioMissed }} audio file{{ syncAudioMissed === 1 ? '' : 's' }} could not be downloaded
    </p>
    <p v-if="syncError" class="settings-note settings-note--error">{{ syncError }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useOnline } from '../composables/useOnline'
import { loadPendingReviews } from '../lib/offline-store'
import { downloadAll, LAST_SYNCED_KEY } from '../lib/sync'
import AppButton from './AppButton.vue'

const lastSynced = defineModel<string | null>('lastSynced', { required: true })

const { isOnline } = useOnline()
const syncInProgress = ref(false)
const syncAudioDone = ref(0)
const syncAudioTotal = ref(0)
const syncError = ref<string | null>(null)
const syncAudioMissed = ref(0)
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
    console.error('[SettingsOffline] Sync failed:', err)
  } finally {
    syncInProgress.value = false
  }
}

function formatSyncDate(iso: string): string {
  return new Date(iso).toLocaleString()
}
</script>
