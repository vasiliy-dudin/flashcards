import { describe, expect, it, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { DEFAULT_SHARED_SETTINGS } from '../../shared/settings'
import { fetchSharedSettings, saveSharedSettings } from '../api/settings'
import { useSettingsStore } from './settings'
import { DEFAULT_SETTINGS } from '../types'

vi.mock('../api/settings', () => ({
  fetchSharedSettings: vi.fn(),
  saveSharedSettings: vi.fn(),
}))

const STORAGE_KEY = 'flashcards:settings'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  vi.mocked(fetchSharedSettings).mockReset()
  vi.mocked(saveSharedSettings).mockReset()
  vi.mocked(saveSharedSettings).mockImplementation(async (patch) => ({
    settings: { ...DEFAULT_SHARED_SETTINGS, ...patch },
    isStored: true,
  }))
})

describe('useSettingsStore', () => {
  it('initialises with DEFAULT_SETTINGS when localStorage is empty', () => {
    const store = useSettingsStore()
    expect(store.settings).toEqual(DEFAULT_SETTINGS)
  })

  it('updateSettings merges a partial patch', () => {
    const store = useSettingsStore()
    store.updateSettings({ fsrsTargetRetention: 0.85 })
    expect(store.settings.fsrsTargetRetention).toBe(0.85)
    // other fields unchanged
    expect(store.settings.applyFuzzing).toBe(DEFAULT_SETTINGS.applyFuzzing)
  })

  it('updateSettings writes to localStorage', () => {
    const store = useSettingsStore()
    store.updateSettings({ maxIntervalDays: 180 })
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, unknown>
    expect(saved.maxIntervalDays).toBe(180)
  })

  it('restores saved settings from localStorage on init', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ fsrsTargetRetention: 0.95, applyFuzzing: false }))
    setActivePinia(createPinia())
    const store = useSettingsStore()
    expect(store.settings.fsrsTargetRetention).toBe(0.95)
    expect(store.settings.applyFuzzing).toBe(false)
    // fields not in storage fall back to defaults
    expect(store.settings.maxIntervalDays).toBe(DEFAULT_SETTINGS.maxIntervalDays)
  })

  it('falls back to DEFAULT_SETTINGS when localStorage contains invalid JSON', () => {
    localStorage.setItem(STORAGE_KEY, 'not valid json{{')
    setActivePinia(createPinia())
    const store = useSettingsStore()
    expect(store.settings).toEqual(DEFAULT_SETTINGS)
  })

  it('autoPlayAudio defaults to false', () => {
    const store = useSettingsStore()
    expect(store.settings.autoPlayAudio).toBe(false)
  })

  it('autoPlayAudio can be toggled via updateSettings', () => {
    const store = useSettingsStore()
    store.updateSettings({ autoPlayAudio: true })
    expect(store.settings.autoPlayAudio).toBe(true)
    store.updateSettings({ autoPlayAudio: false })
    expect(store.settings.autoPlayAudio).toBe(false)
  })

  it('new fields added to DEFAULT_SETTINGS get their default value even if absent in stored JSON', () => {
    // Simulate an old stored object missing a new field
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ maxIntervalDays: 180 }))
    setActivePinia(createPinia())
    const store = useSettingsStore()
    // aiPrompt exists in DEFAULT_SETTINGS but not in the stored object
    expect(store.settings.aiPrompt).toBe(DEFAULT_SETTINGS.aiPrompt)
  })
})

describe('shared settings on the server', () => {
  it('saves shared settings to the server but keeps device settings local', () => {
    const store = useSettingsStore()
    store.updateSettings({ limitNewCardsPerDay: 10, theme: 'dark' })
    expect(saveSharedSettings).toHaveBeenCalledWith({ limitNewCardsPerDay: 10 })
    store.updateSettings({ autoPlayAudio: true })
    expect(saveSharedSettings).toHaveBeenCalledTimes(1)
  })

  it('reports a failed save instead of hiding it', async () => {
    vi.mocked(saveSharedSettings).mockRejectedValue(new Error('Invalid or unknown settings: maxIntervalDays'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const store = useSettingsStore()
    store.updateSettings({ maxIntervalDays: 0 })
    await vi.waitFor(() => expect(store.sharedSettingsError).toBe('Invalid or unknown settings: maxIntervalDays'))
  })

  it('takes the stored server settings and keeps device settings', async () => {
    vi.mocked(fetchSharedSettings).mockResolvedValue({
      settings: { ...DEFAULT_SHARED_SETTINGS, limitNewCardsPerDay: 12 },
      isStored: true,
    })
    const store = useSettingsStore()
    store.updateSettings({ theme: 'dark' })
    await store.loadSharedSettings()
    expect(store.settings.limitNewCardsPerDay).toBe(12)
    expect(store.settings.theme).toBe('dark')
    expect(saveSharedSettings).not.toHaveBeenCalled()
  })

  it('seeds the server with this device settings when nothing is stored yet', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ limitNewCardsPerDay: 7, theme: 'dark' }))
    setActivePinia(createPinia())
    vi.mocked(fetchSharedSettings).mockResolvedValue({ settings: DEFAULT_SHARED_SETTINGS, isStored: false })
    const store = useSettingsStore()
    await store.loadSharedSettings()
    expect(saveSharedSettings).toHaveBeenCalledWith({ ...DEFAULT_SHARED_SETTINGS, limitNewCardsPerDay: 7 })
    expect(store.settings.limitNewCardsPerDay).toBe(7)
  })
})
