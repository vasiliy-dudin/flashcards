// @vitest-environment node
import Database from 'better-sqlite3'
import { beforeEach, describe, expect, it } from 'vitest'
import { applyFsrsStateMigration } from './fsrs-migration.js'

// Mirrors the production cards table before the migration, including startup-patched columns
const LEGACY_CARDS_TABLE = `
  CREATE TABLE cards (
    id TEXT PRIMARY KEY NOT NULL, word TEXT NOT NULL, definition TEXT NOT NULL,
    examples TEXT NOT NULL, dictionary TEXT NOT NULL, ai_example TEXT NOT NULL,
    audio_url TEXT, deck_id TEXT NOT NULL, tags TEXT NOT NULL,
    interval INTEGER NOT NULL, due_date TEXT NOT NULL, created_at TEXT NOT NULL,
    in_review INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0,
    stability REAL, difficulty REAL, category TEXT NOT NULL DEFAULT 'General'
  )
`

const LEGACY_COLUMNS = 'id, word, definition, examples, dictionary, ai_example, audio_url, deck_id, tags, interval, due_date, created_at, in_review, archived, stability, difficulty, category'

interface LegacyCard {
  id: string
  interval: number
  dueDate: string
  createdAt: string
  stability: number | null
  difficulty: number | null
}

interface MigratedCard {
  id: string
  state: number
  due_at: string | null
  last_review_at: string | null
  reps: number
  lapses: number
  scheduled_days: number
  learning_step: number
}

const LEGACY_CARDS: LegacyCard[] = [
  { id: 'fsrs', interval: 7, dueDate: '2026-04-17', createdAt: '2025-12-24T23:47:54.058Z', stability: 6.5, difficulty: 4.2 },
  { id: 'legacy-long', interval: 7, dueDate: '2026-04-10', createdAt: '2026-03-01', stability: null, difficulty: null },
  { id: 'legacy-again', interval: 1, dueDate: '2026-04-11', createdAt: '2026-03-31T09:23:09.035Z', stability: null, difficulty: null },
  { id: 'new', interval: 1, dueDate: '2026-04-10', createdAt: '2026-04-10T08:00:00.000Z', stability: null, difficulty: null },
]

function insertLegacyCard(sqlite: Database.Database, card: LegacyCard): void {
  sqlite.prepare(`
    INSERT INTO cards (id, word, definition, examples, dictionary, ai_example, audio_url, deck_id, tags,
      interval, due_date, created_at, in_review, archived, stability, difficulty)
    VALUES (?, 'word', 'definition', '[]', '{}', 'example', NULL, 'deck', '[]', ?, ?, ?, 1, 0, ?, ?)
  `).run(card.id, card.interval, card.dueDate, card.createdAt, card.stability, card.difficulty)
}

function readLegacyColumns(sqlite: Database.Database): unknown[] {
  return sqlite.prepare(`SELECT ${LEGACY_COLUMNS} FROM cards ORDER BY id`).all()
}

function readMigratedCard(sqlite: Database.Database, id: string): MigratedCard {
  return sqlite.prepare(
    'SELECT id, state, due_at, last_review_at, reps, lapses, scheduled_days, learning_step FROM cards WHERE id = ?',
  ).get(id) as MigratedCard
}

describe('applyFsrsStateMigration', () => {
  let sqlite: Database.Database

  beforeEach(() => {
    sqlite = new Database(':memory:')
    sqlite.prepare(LEGACY_CARDS_TABLE).run()
    for (const card of LEGACY_CARDS) insertLegacyCard(sqlite, card)
  })

  it('marks cards with an FSRS memory state as Review', () => {
    applyFsrsStateMigration(sqlite)
    expect(readMigratedCard(sqlite, 'fsrs')).toEqual({
      id: 'fsrs',
      state: 2,
      due_at: '2026-04-17T00:00:00.000Z',
      last_review_at: '2026-04-10T00:00:00.000Z',
      reps: 1,
      lapses: 0,
      scheduled_days: 7,
      learning_step: 0,
    })
  })

  it('keeps legacy progress for cards without an FSRS memory state', () => {
    applyFsrsStateMigration(sqlite)
    expect(readMigratedCard(sqlite, 'legacy-long')).toMatchObject({
      state: 2, scheduled_days: 7, last_review_at: '2026-04-03T00:00:00.000Z',
    })
    expect(readMigratedCard(sqlite, 'legacy-again')).toMatchObject({
      state: 2, scheduled_days: 1, last_review_at: '2026-04-10T00:00:00.000Z',
    })
  })

  it('marks never-reviewed cards as New and due on their legacy due date', () => {
    applyFsrsStateMigration(sqlite)
    expect(readMigratedCard(sqlite, 'new')).toEqual({
      id: 'new',
      state: 0,
      due_at: '2026-04-10T00:00:00.000Z',
      last_review_at: null,
      reps: 0,
      lapses: 0,
      scheduled_days: 0,
      learning_step: 0,
    })
  })

  it('makes a card with an unparsable due date due instead of leaving it unscheduled', () => {
    insertLegacyCard(sqlite, { id: 'broken', interval: 1, dueDate: 'broken', createdAt: 'broken', stability: null, difficulty: null })
    applyFsrsStateMigration(sqlite)
    expect(readMigratedCard(sqlite, 'broken').due_at).not.toBeNull()
  })

  it('leaves every legacy column unchanged', () => {
    const before = readLegacyColumns(sqlite)
    applyFsrsStateMigration(sqlite)
    expect(readLegacyColumns(sqlite)).toEqual(before)
  })

  it('does not touch card state when run again', () => {
    applyFsrsStateMigration(sqlite)
    sqlite.prepare("UPDATE cards SET state = 1, learning_step = 1 WHERE id = 'new'").run()
    applyFsrsStateMigration(sqlite)
    expect(readMigratedCard(sqlite, 'new')).toMatchObject({ state: 1, learning_step: 1 })
  })

  it('creates the review_logs table and keeps existing logs when run again', () => {
    applyFsrsStateMigration(sqlite)
    sqlite.prepare(`
      INSERT INTO review_logs (id, card_id, rating, review_time, state, scheduled_days, learning_step)
      VALUES ('log-1', 'fsrs', 3, '2026-04-17T10:00:00.000Z', 2, 7, 0)
    `).run()
    applyFsrsStateMigration(sqlite)
    expect(sqlite.prepare('SELECT COUNT(*) AS count FROM review_logs').get()).toEqual({ count: 1 })
  })

  it('rolls back all changes when the migration fails', () => {
    const brokenDb = new Database(':memory:')
    // No stability column: the backfill fails after the new columns were added
    brokenDb.prepare('CREATE TABLE cards (id TEXT PRIMARY KEY, interval INTEGER, due_date TEXT, created_at TEXT)').run()
    expect(() => applyFsrsStateMigration(brokenDb)).toThrow()
    const columns = brokenDb.prepare("PRAGMA table_info('cards')").all() as Array<{ name: string }>
    expect(columns.map(c => c.name)).toEqual(['id', 'interval', 'due_date', 'created_at'])
  })
})
