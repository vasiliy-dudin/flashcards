import type { FsrsConfig } from './fsrs'

/** Settings that shape learning data and are kept on the server, so every device behaves the same. */
export interface SharedSettings {
  maxIntervalDays: number
  applyFuzzing: boolean
  retireCards: boolean
  reviewInReverse: boolean
  /** null means unlimited */
  limitNewCardsPerDay: number | null
  /** Custom instruction prepended to the AI prompt when generating card content */
  aiPrompt: string
  /** Target recall probability at each review (0–1) */
  fsrsTargetRetention: number
  /** FSRS-6 parameter vector w (21 values) */
  fsrsParameters: number[]
}

export const DEFAULT_SHARED_SETTINGS: SharedSettings = {
  maxIntervalDays: 365,
  applyFuzzing: true,
  retireCards: true,
  reviewInReverse: false,
  limitNewCardsPerDay: 5,
  aiPrompt: '',
  fsrsTargetRetention: 0.9,
  fsrsParameters: [
    0.212, 1.2931, 2.3065, 8.2956,
    6.4133, 0.8334, 3.0194, 0.001,
    1.8722, 0.1666, 0.796, 1.4835,
    0.0614, 0.2629, 1.6483, 0.6014,
    1.8729, 0.5425, 0.0912, 0.0658,
    0.1542,
  ],
}

export const SHARED_SETTING_KEYS = Object.keys(DEFAULT_SHARED_SETTINGS) as Array<keyof SharedSettings>

/** Returns only the shared settings from a larger settings object, as plain values. */
export function pickSharedSettings(source: SharedSettings): SharedSettings {
  return {
    maxIntervalDays: source.maxIntervalDays,
    applyFuzzing: source.applyFuzzing,
    retireCards: source.retireCards,
    reviewInReverse: source.reviewInReverse,
    limitNewCardsPerDay: source.limitNewCardsPerDay,
    aiPrompt: source.aiPrompt,
    fsrsTargetRetention: source.fsrsTargetRetention,
    // Copy: on the client the array may be a reactive proxy, which IndexedDB and JSON diffing do not expect
    fsrsParameters: [...source.fsrsParameters],
  }
}

/** Extracts the scheduler settings. */
export function toFsrsConfig(settings: SharedSettings): FsrsConfig {
  return {
    fsrsTargetRetention: settings.fsrsTargetRetention,
    fsrsParameters: [...settings.fsrsParameters],
    maxIntervalDays: settings.maxIntervalDays,
    applyFuzzing: settings.applyFuzzing,
  }
}
