import { existsSync, mkdirSync, renameSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { applyCategoriesMigration } from './categories-migration.js'
import { recoverInterruptedRestore, removeDatabaseFiles, removeSidecarFiles } from './database-files.js'
import { applyFsrsStateMigration } from './fsrs-migration.js'
import * as schema from './schema.js'

const ROOT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
// Tests set FLASHCARDS_DB_PATH to ':memory:' so they never touch the real database
const DB_PATH = process.env.FLASHCARDS_DB_PATH ?? join(ROOT_DIR, 'data', 'flashcards.db')
const MIGRATIONS_DIR = join(ROOT_DIR, 'drizzle')
// Both live next to DB_PATH so that renames stay on one filesystem and remain atomic
const RESTORE_CANDIDATE_PATH = `${DB_PATH}.restore`
const PREVIOUS_DB_PATH = `${DB_PATH}.previous`
const INTEGRITY_OK = 'ok'

function applyStartupPatches(connection: Database.Database): void {
  const columns = connection.prepare("PRAGMA table_info('cards')").all() as Array<{ name: string }>
  if (!columns.some(c => c.name === 'in_review')) {
    connection.prepare("ALTER TABLE cards ADD COLUMN in_review INTEGER NOT NULL DEFAULT 0").run()
    console.log('[db] Applied in_review column via startup patch')
  }
  if (!columns.some(c => c.name === 'archived')) {
    connection.prepare("ALTER TABLE cards ADD COLUMN archived INTEGER NOT NULL DEFAULT 0").run()
    console.log('[db] Applied archived column via startup patch')
  }
  if (!columns.some(c => c.name === 'stability')) {
    connection.prepare("ALTER TABLE cards ADD COLUMN stability REAL").run()
    console.log('[db] Applied stability column via startup patch')
  }
  if (!columns.some(c => c.name === 'difficulty')) {
    connection.prepare("ALTER TABLE cards ADD COLUMN difficulty REAL").run()
    console.log('[db] Applied difficulty column via startup patch')
  }
  if (!columns.some(c => c.name === 'category')) {
    connection.prepare("ALTER TABLE cards ADD COLUMN category TEXT NOT NULL DEFAULT 'General'").run()
    console.log('[db] Applied category column via startup patch')
  }
  applyCategoriesMigration(connection)

  const llmUsageTable = connection.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'llm_usage'",
  ).get()
  if (!llmUsageTable) {
    connection.prepare(
      "CREATE TABLE llm_usage (date TEXT PRIMARY KEY, request_count INTEGER NOT NULL)",
    ).run()
    console.log('[db] Created llm_usage table via startup patch')
  }

  connection.prepare(
    'CREATE TABLE IF NOT EXISTS app_settings (id INTEGER PRIMARY KEY NOT NULL, data TEXT NOT NULL)',
  ).run()

  // Must run after the patches above: it reads the stability column they add
  applyFsrsStateMigration(connection)
}

function upgradeSchema(connection: Database.Database): void {
  migrate(drizzle(connection, { schema }), { migrationsFolder: MIGRATIONS_DIR })
  applyStartupPatches(connection)
}

function openDatabase(path: string): Database.Database {
  const connection = new Database(path)
  try {
    connection.pragma('journal_mode = WAL')
    upgradeSchema(connection)
  } catch (err) {
    connection.close()
    throw err
  }
  return connection
}

mkdirSync(dirname(DB_PATH), { recursive: true })
if (recoverInterruptedRestore(DB_PATH, PREVIOUS_DB_PATH)) {
  console.warn('[db] Previous restore was interrupted; the database from before it was put back')
}

let sqlite = openDatabase(DB_PATH)

// export let enables ES module live bindings: all importers see the new instance
// automatically after restoreDb() reassigns this variable
export let db = drizzle(sqlite, { schema })
console.log('[db] Migrations applied, database ready')

function activateConnection(connection: Database.Database): void {
  sqlite = connection
  db = drizzle(connection, { schema })
}

/** Writes a consistent snapshot of the live database (including WAL contents) to destPath. */
export async function backupDb(destPath: string): Promise<void> {
  await sqlite.backup(destPath)
}

/** Checks the restore candidate and upgrades it to the current schema, leaving a single self-contained file. */
function prepareRestoreCandidate(candidatePath: string): void {
  const candidate = new Database(candidatePath)
  try {
    // Throws "file is not a database" for anything that is not SQLite
    const integrity = candidate.pragma('integrity_check', { simple: true })
    if (integrity !== INTEGRITY_OK) {
      throw new Error(`Backup database is corrupted: ${String(integrity)}`)
    }
    const cardsTable = candidate.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'cards'",
    ).get()
    // An empty file is a valid SQLite database; without this check it would wipe all cards
    if (!cardsTable) throw new Error('Backup database contains no cards table')
    upgradeSchema(candidate)
    // Moves any WAL content into the main file so it can be renamed on its own
    candidate.pragma('journal_mode = DELETE')
  } finally {
    candidate.close()
  }
}

function closeLiveDatabase(): void {
  const [checkpoint] = sqlite.pragma('wal_checkpoint(TRUNCATE)') as Array<{ busy: number }>
  if (checkpoint.busy !== 0) {
    throw new Error('Database is in use by another process; restore aborted')
  }
  sqlite.close()
  // Safe after a complete TRUNCATE checkpoint: the WAL holds no unmerged data
  removeSidecarFiles(DB_PATH)
}

function rollbackToPreviousDatabase(): void {
  // PREVIOUS_DB_PATH exists only if the live file was already moved away
  if (existsSync(PREVIOUS_DB_PATH)) {
    removeDatabaseFiles(DB_PATH)
    renameSync(PREVIOUS_DB_PATH, DB_PATH)
  }
  activateConnection(openDatabase(DB_PATH))
}

function swapInRestoreCandidate(candidatePath: string): void {
  // Only the database from before the latest restore is kept
  removeDatabaseFiles(PREVIOUS_DB_PATH)
  closeLiveDatabase()
  try {
    renameSync(DB_PATH, PREVIOUS_DB_PATH)
    renameSync(candidatePath, DB_PATH)
    activateConnection(openDatabase(DB_PATH))
  } catch (err) {
    console.error('[db] Swapping in restored database failed, rolling back:', err)
    rollbackToPreviousDatabase()
    throw err
  }
}

/**
 * Replaces the live database with dbBytes; on any failure the live database stays as it was.
 * The replaced database is kept as `<db>.previous` until the next restore, as a manual undo.
 */
export function restoreDb(dbBytes: Uint8Array): void {
  removeDatabaseFiles(RESTORE_CANDIDATE_PATH)
  writeFileSync(RESTORE_CANDIDATE_PATH, dbBytes)
  try {
    prepareRestoreCandidate(RESTORE_CANDIDATE_PATH)
    swapInRestoreCandidate(RESTORE_CANDIDATE_PATH)
  } finally {
    removeDatabaseFiles(RESTORE_CANDIDATE_PATH)
  }
  console.log('[db] Database replaced from restore')
}
