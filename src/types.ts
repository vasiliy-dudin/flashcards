import type { WordCategory } from '../shared/categories'
import { DEFAULT_SHARED_SETTINGS, type SharedSettings } from '../shared/settings'

export interface DictionaryEntry {
  transcription: string
  meanings: string[]
}

export interface Card {
  id: string
  word: string
  definition: string
  examples: string[]
  dictionary: DictionaryEntry
  aiExample: string
  audioUrl: string | null
  deckId: string
  /** Full tag paths, e.g. ["grammar/tense/past", "phrasal-verbs"] */
  tags: string[]
  /** Set by the server: rules on creation, then AI classification or a manual edit; [] only for very old cached cards */
  categories: WordCategory[]
  /** ISO timestamp of the last AI classification or manual category edit; null = not classified yet */
  classifiedAt: string | null
  /** Review interval in days */
  interval: number
  /** ISO date string YYYY-MM-DD */
  dueDate: string
  /** ISO date string */
  createdAt: string
  /** Whether the card has been manually enrolled in the review queue */
  inReview: boolean
  /** Whether the card has been archived (excluded from review queue) */
  archived: boolean
  /** FSRS memory stability in days; null for cards not yet reviewed under FSRS */
  stability: number | null
  /** FSRS difficulty [1, 10]; null for cards not yet reviewed under FSRS */
  difficulty: number | null
  /** FSRS state: 0 New, 1 Learning, 2 Review, 3 Relearning */
  state: number
  /** ISO timestamp when the card is next due; null only for cards created before the FSRS state migration */
  dueAt: string | null
  /** ISO timestamp of the last review; null for cards never reviewed */
  lastReviewAt: string | null
  reps: number
  lapses: number
  /** Interval assigned at the last review, in fractional days */
  scheduledDays: number
  /** Index of the current learning or relearning step */
  learningStep: number
}

export interface Deck {
  id: string
  name: string
  parentId: string | null
  createdAt: string
}

export interface Tag {
  /** Full hierarchical path, e.g. "grammar/tense/past" */
  name: string
  cardCount: number
}

export const THEMES = ['dark', 'light'] as const
export type Theme = typeof THEMES[number]

export const VIEW_MODES = ['grid', 'table'] as const
export type ViewMode = typeof VIEW_MODES[number]

export type SortKey = 'createdAt' | 'word' | 'dueDate' | 'interval'
export type SortDir = 'asc' | 'desc'
export type SortValue = `${SortKey}:${SortDir}`

export type TableColumnId =
  'word' | 'translation' | 'transcription' | 'tags' | 'categories' | 'interval' | 'dueDate' | 'createdAt'

export const ALL_TABLE_COLUMNS: TableColumnId[] =
  ['word', 'translation', 'transcription', 'tags', 'categories', 'interval', 'dueDate', 'createdAt']

// Categories start hidden: the table is wide already, and tags carry most of the same signal
const DEFAULT_TABLE_COLUMNS: TableColumnId[] = ALL_TABLE_COLUMNS.filter(id => id !== 'categories')

/** Settings kept on this device only: presentation preferences that may differ between phone and laptop. */
export interface DeviceSettings {
  /** Show card definitions (translations) in grid/table card views */
  showTranslation: boolean
  /** UI color scheme */
  theme: Theme
  /** How card lists are shown */
  viewMode: ViewMode
  /** Columns visible in table view */
  enabledTableColumns: TableColumnId[]
  /** Automatically play audio when a card is revealed during review */
  autoPlayAudio: boolean
}

export type SettingsConfig = SharedSettings & DeviceSettings

const DEFAULT_DEVICE_SETTINGS: DeviceSettings = {
  showTranslation: true,
  theme: 'light',
  viewMode: 'grid',
  enabledTableColumns: [...DEFAULT_TABLE_COLUMNS],
  autoPlayAudio: false,
}

export const DEFAULT_SETTINGS: SettingsConfig = { ...DEFAULT_SHARED_SETTINGS, ...DEFAULT_DEVICE_SETTINGS }
