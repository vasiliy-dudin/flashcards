import type Database from 'better-sqlite3'

// Frozen copies of ts-fsrs State values: this migration must keep its meaning
// even if the library's enum ever changes.
const STATE_NEW = 0
const STATE_REVIEW = 2

const ISO_TIMESTAMP_FORMAT = '%Y-%m-%dT%H:%M:%fZ'

const CARD_STATE_COLUMNS = [
  'state INTEGER NOT NULL DEFAULT 0',
  'due_at TEXT',
  'last_review_at TEXT',
  'reps INTEGER NOT NULL DEFAULT 0',
  'lapses INTEGER NOT NULL DEFAULT 0',
  'scheduled_days REAL NOT NULL DEFAULT 0',
  'learning_step INTEGER NOT NULL DEFAULT 0',
] as const

function hasColumn(sqlite: Database.Database, table: string, column: string): boolean {
  const columns = sqlite.prepare(`PRAGMA table_info('${table}')`).all() as Array<{ name: string }>
  return columns.some(c => c.name === column)
}

function addCardStateColumns(sqlite: Database.Database): void {
  for (const definition of CARD_STATE_COLUMNS) {
    sqlite.prepare(`ALTER TABLE cards ADD COLUMN ${definition}`).run()
  }
}

// Only the new columns are written; legacy columns stay untouched so nothing is lost.
function backfillCardState(sqlite: Database.Database): void {
  // An unparsable legacy due date makes the card due now rather than hiding it
  sqlite.prepare(`
    UPDATE cards SET due_at = COALESCE(
      strftime('${ISO_TIMESTAMP_FORMAT}', substr(due_date, 1, 10)),
      strftime('${ISO_TIMESTAMP_FORMAT}', 'now')
    )
  `).run()

  // A card has learning progress when it has an FSRS memory state or was scheduled
  // past its creation day (legacy algorithm or former Mochi import).
  sqlite.prepare(`
    UPDATE cards SET
      state = ${STATE_REVIEW},
      last_review_at = strftime('${ISO_TIMESTAMP_FORMAT}', substr(due_date, 1, 10), printf('-%d days', interval)),
      scheduled_days = interval,
      reps = 1
    WHERE stability IS NOT NULL
       OR interval > 1
       OR substr(due_date, 1, 10) <> substr(created_at, 1, 10)
  `).run()
}

function createReviewLogsTable(sqlite: Database.Database): void {
  sqlite.prepare(`
    CREATE TABLE IF NOT EXISTS review_logs (
      id TEXT PRIMARY KEY NOT NULL,
      card_id TEXT NOT NULL,
      rating INTEGER NOT NULL,
      review_time TEXT NOT NULL,
      state INTEGER NOT NULL,
      stability REAL,
      difficulty REAL,
      due_at TEXT,
      last_review_at TEXT,
      scheduled_days REAL NOT NULL,
      learning_step INTEGER NOT NULL
    )
  `).run()
  sqlite.prepare('CREATE INDEX IF NOT EXISTS review_logs_card_id_idx ON review_logs (card_id)').run()
}

function logMigrationSummary(sqlite: Database.Database): void {
  const counts = sqlite.prepare(
    `SELECT SUM(state = ${STATE_REVIEW}) AS review, SUM(state = ${STATE_NEW}) AS new FROM cards`,
  ).get() as { review: number | null; new: number | null }
  console.log(`[db] FSRS state migration: ${counts.review ?? 0} cards with progress, ${counts.new ?? 0} new cards`)
}

/**
 * Adds FSRS card state columns and the review_logs table, backfilling state from legacy columns.
 * Runs in one transaction and is idempotent: it only migrates when the state column is missing.
 */
export function applyFsrsStateMigration(sqlite: Database.Database): void {
  const migrate = sqlite.transaction(() => {
    if (!hasColumn(sqlite, 'cards', 'state')) {
      addCardStateColumns(sqlite)
      backfillCardState(sqlite)
      logMigrationSummary(sqlite)
    }
    createReviewLogsTable(sqlite)
  })
  // IMMEDIATE takes the write lock up front: a deferred transaction that reads the schema
  // first fails with "database is locked" instead of waiting when another connection migrates.
  migrate.immediate()
}
