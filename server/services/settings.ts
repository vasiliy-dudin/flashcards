import { eq } from 'drizzle-orm'
import { db } from '../db/index.js'
import { appSettings } from '../db/schema.js'
import { createFsrsScheduler } from '../../shared/fsrs.js'
import {
  DEFAULT_SHARED_SETTINGS,
  pickSharedSettings,
  SHARED_SETTING_KEYS,
  toFsrsConfig,
  type SharedSettings,
} from '../../shared/settings.js'

const SETTINGS_ROW_ID = 1
// Same bounds the settings screen enforces
const MIN_TARGET_RETENTION = 0.5
const MAX_TARGET_RETENTION = 0.99
const MIN_INTERVAL_DAYS = 1

/** Thrown when a settings update is malformed or out of range; nothing is saved. */
export class InvalidSettingsError extends Error {}

export interface StoredSettings {
  settings: SharedSettings
  /** False until a device has saved settings, so the first device can seed them with its own */
  isStored: boolean
}

function isBoolean(value: unknown): boolean {
  return typeof value === 'boolean'
}

function isWholeNumberAtLeast(value: unknown, min: number): boolean {
  return Number.isInteger(value) && (value as number) >= min
}

const VALIDATORS: { [K in keyof SharedSettings]: (value: unknown) => boolean } = {
  maxIntervalDays: value => isWholeNumberAtLeast(value, MIN_INTERVAL_DAYS),
  applyFuzzing: isBoolean,
  retireCards: isBoolean,
  reviewInReverse: isBoolean,
  limitNewCardsPerDay: value => value === null || isWholeNumberAtLeast(value, 0),
  aiPrompt: value => typeof value === 'string',
  fsrsTargetRetention: value => typeof value === 'number' && value >= MIN_TARGET_RETENTION && value <= MAX_TARGET_RETENTION,
  fsrsParameters: value => Array.isArray(value) && value.every(item => typeof item === 'number' && Number.isFinite(item)),
}

function isSharedSettingKey(key: string): key is keyof SharedSettings {
  return (SHARED_SETTING_KEYS as string[]).includes(key)
}

function parseSettingsPatch(value: unknown): Partial<SharedSettings> {
  if (typeof value !== 'object' || value === null) throw new InvalidSettingsError('Settings must be an object')
  const entries = Object.entries(value as Record<string, unknown>)
  const invalidKeys = entries
    .filter(([key, item]) => !isSharedSettingKey(key) || !VALIDATORS[key](item))
    .map(([key]) => key)
  if (invalidKeys.length > 0) throw new InvalidSettingsError(`Invalid or unknown settings: ${invalidKeys.join(', ')}`)
  return Object.fromEntries(entries) as Partial<SharedSettings>
}

/** Returns the shared settings, with defaults for anything not stored yet. */
export function readSettings(): StoredSettings {
  const row = db.select().from(appSettings).where(eq(appSettings.id, SETTINGS_ROW_ID)).get()
  // Merging over defaults fills in settings added by later app versions
  const settings = pickSharedSettings({ ...DEFAULT_SHARED_SETTINGS, ...row?.data })
  return { settings, isStored: row !== undefined }
}

/** Validates and saves a partial settings update; returns the full settings now in effect. */
export async function saveSettings(patch: unknown): Promise<SharedSettings> {
  const next = { ...readSettings().settings, ...parseSettingsPatch(patch) }
  try {
    // ts-fsrs checks the parameter count and ranges; a scheduler that cannot be built must never be saved
    await createFsrsScheduler(toFsrsConfig(next))
  } catch (err) {
    throw new InvalidSettingsError(`FSRS settings rejected: ${err instanceof Error ? err.message : String(err)}`)
  }
  db.insert(appSettings)
    .values({ id: SETTINGS_ROW_ID, data: next })
    .onConflictDoUpdate({ target: appSettings.id, set: { data: next } })
    .run()
  return next
}
