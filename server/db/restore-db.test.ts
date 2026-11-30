// @vitest-environment node
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type DbModule = typeof import('./index.js')

const DB_FILENAME = 'flashcards.db'
const BUSY_TIMEOUT_TEST_MS = 15_000

let tempDir: string
let dbModule: DbModule

function readMarker(): string {
  const row = dbModule.db.$client.prepare('SELECT value FROM marker').get() as { value: string }
  return row.value
}

function setMarker(value: string): void {
  dbModule.db.$client.prepare('UPDATE marker SET value = ?').run(value)
}

function readPreviousMarker(): string {
  const previous = new Database(join(tempDir, `${DB_FILENAME}.previous`))
  try {
    const row = previous.prepare('SELECT value FROM marker').get() as { value: string }
    return row.value
  } finally {
    previous.close()
  }
}

async function takeBackupBytes(): Promise<Uint8Array> {
  const backupPath = join(tempDir, 'snapshot.db')
  await dbModule.backupDb(backupPath)
  const bytes = new Uint8Array(readFileSync(backupPath))
  rmSync(backupPath)
  return bytes
}

beforeEach(async () => {
  tempDir = mkdtempSync(join(tmpdir(), 'flashcards-restore-'))
  vi.stubEnv('FLASHCARDS_DB_PATH', join(tempDir, DB_FILENAME))
  vi.resetModules()
  dbModule = await import('./index.js')
  dbModule.db.$client.exec("CREATE TABLE marker (value TEXT NOT NULL); INSERT INTO marker VALUES ('initial')")
})

afterEach(() => {
  // The connection must be closed first, otherwise Windows refuses to delete the files
  dbModule.db.$client.close()
  vi.unstubAllEnvs()
  rmSync(tempDir, { recursive: true, force: true })
})

describe('restoreDb', () => {
  it('replaces the live data with the backup and keeps the replaced database as .previous', async () => {
    setMarker('from-backup')
    const backup = await takeBackupBytes()
    setMarker('changed-after-backup')

    dbModule.restoreDb(backup)

    expect(readMarker()).toBe('from-backup')
    expect(readdirSync(tempDir).filter(name => name.includes('.restore'))).toEqual([])
    expect(readPreviousMarker()).toBe('changed-after-backup')
  })

  it('keeps only the database from before the latest restore', async () => {
    const backup = await takeBackupBytes()
    setMarker('first-live')
    dbModule.restoreDb(backup)
    setMarker('second-live')

    dbModule.restoreDb(backup)

    expect(readPreviousMarker()).toBe('second-live')
  })

  it('rejects a file that is not a SQLite database and keeps the live data usable', () => {
    setMarker('live')

    expect(() => dbModule.restoreDb(new TextEncoder().encode('not a database'))).toThrow()

    expect(readMarker()).toBe('live')
    setMarker('still-writable')
    expect(readMarker()).toBe('still-writable')
  })

  it('rejects an empty SQLite database instead of wiping all cards', () => {
    const emptyPath = join(tempDir, 'empty.db')
    new Database(emptyPath).close()
    const emptyBytes = new Uint8Array(readFileSync(emptyPath))
    setMarker('live')

    expect(() => dbModule.restoreDb(emptyBytes)).toThrow(/no cards table/)

    expect(readMarker()).toBe('live')
  })

  it('aborts without changes while another connection holds a read transaction', async () => {
    const backup = await takeBackupBytes()
    setMarker('live')
    const reader = new Database(join(tempDir, DB_FILENAME))
    reader.prepare('BEGIN').run()
    reader.prepare('SELECT * FROM marker').all()

    try {
      expect(() => dbModule.restoreDb(backup)).toThrow(/in use by another process/)
    } finally {
      reader.prepare('COMMIT').run()
      reader.close()
    }

    expect(readMarker()).toBe('live')
  }, BUSY_TIMEOUT_TEST_MS)
})

describe('startup after an interrupted restore', () => {
  it('puts the previous database back when the live file is missing', async () => {
    setMarker('before-crash')
    const dbPath = join(tempDir, DB_FILENAME)
    const snapshot = await takeBackupBytes()
    dbModule.db.$client.close()
    rmSync(dbPath)
    writeFileSync(`${dbPath}.previous`, snapshot)

    vi.resetModules()
    dbModule = await import('./index.js')

    expect(readMarker()).toBe('before-crash')
    expect(readdirSync(tempDir)).not.toContain(`${DB_FILENAME}.previous`)
  })
})
