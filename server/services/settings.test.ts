// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest'
import { db } from '../db/index.js'
import { appSettings } from '../db/schema.js'
import { DEFAULT_SHARED_SETTINGS } from '../../shared/settings.js'
import { InvalidSettingsError, readSettings, saveSettings } from './settings.js'

afterEach(() => {
  db.delete(appSettings).run()
})

describe('readSettings', () => {
  it('returns defaults and reports that nothing is stored yet', () => {
    expect(readSettings()).toEqual({ settings: DEFAULT_SHARED_SETTINGS, isStored: false })
  })
})

describe('saveSettings', () => {
  it('merges a partial update over the current settings and stores it', async () => {
    await saveSettings({ limitNewCardsPerDay: 10, aiPrompt: 'Use British spelling' })
    await saveSettings({ applyFuzzing: false })
    expect(readSettings()).toEqual({
      settings: { ...DEFAULT_SHARED_SETTINGS, limitNewCardsPerDay: 10, aiPrompt: 'Use British spelling', applyFuzzing: false },
      isStored: true,
    })
  })

  it('accepts an unlimited new-card limit', async () => {
    await saveSettings({ limitNewCardsPerDay: null })
    expect(readSettings().settings.limitNewCardsPerDay).toBeNull()
  })

  it.each([
    [{ maxIntervalDays: 0 }],
    [{ fsrsTargetRetention: 1.5 }],
    [{ limitNewCardsPerDay: -1 }],
    [{ applyFuzzing: 'yes' }],
    [{ theme: 'dark' }],
    [{ fsrsParameters: [1, 2, 3] }],
  ])('rejects %j and saves nothing', async (patch) => {
    await expect(saveSettings(patch)).rejects.toBeInstanceOf(InvalidSettingsError)
    expect(readSettings().isStored).toBe(false)
  })
})
