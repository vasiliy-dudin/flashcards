import { defineStore } from 'pinia'
import { ref } from 'vue'
import { pickSharedSettings, SHARED_SETTING_KEYS, type SharedSettings } from '../../shared/settings'
import { fetchSharedSettings, saveSharedSettings } from '../api/settings'
import { type SettingsConfig, DEFAULT_SETTINGS } from '../types'

const STORAGE_KEY = 'flashcards:settings'

function loadFromStorage(): SettingsConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_SETTINGS }
    // Merge with defaults so new fields added later always have a value
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<SettingsConfig>) }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

function pickSharedPatch(patch: Partial<SettingsConfig>): Partial<SharedSettings> {
  return Object.fromEntries(
    Object.entries(patch).filter(([key]) => (SHARED_SETTING_KEYS as string[]).includes(key)),
  ) as Partial<SharedSettings>
}

export const useSettingsStore = defineStore('settings', () => {
  // The local copy also serves offline use; shared settings in it are a cache of the server's
  const settings = ref<SettingsConfig>(loadFromStorage())
  const sharedSettingsError = ref<string | null>(null)

  function applyLocally(patch: Partial<SettingsConfig>): void {
    settings.value = { ...settings.value, ...patch }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings.value))
  }

  async function pushSharedSettings(patch: Partial<SharedSettings>): Promise<void> {
    try {
      const { settings: stored } = await saveSharedSettings(patch)
      sharedSettingsError.value = null
      applyLocally(stored)
    } catch (err) {
      sharedSettingsError.value = err instanceof Error ? err.message : 'Could not save settings to the server.'
      console.error('[settings] Saving shared settings failed:', err)
    }
  }

  /** Applies a change on this device at once; shared settings are also saved to the server. */
  function updateSettings(patch: Partial<SettingsConfig>): void {
    applyLocally(patch)
    const sharedPatch = pickSharedPatch(patch)
    // pushSharedSettings reports its own failures through sharedSettingsError
    if (Object.keys(sharedPatch).length > 0) void pushSharedSettings(sharedPatch)
  }

  /** Loads the shared settings from the server; the first device to connect seeds the server with its own. */
  async function loadSharedSettings(): Promise<void> {
    const { settings: stored, isStored } = await fetchSharedSettings()
    if (isStored) {
      applyLocally(stored)
      return
    }
    await pushSharedSettings(pickSharedSettings(settings.value))
  }

  return { settings, sharedSettingsError, updateSettings, loadSharedSettings }
})
