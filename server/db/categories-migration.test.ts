// @vitest-environment node
import Database from 'better-sqlite3'
import { beforeEach, describe, expect, it } from 'vitest'
import { applyCategoriesMigration } from './categories-migration.js'

// Only the columns the migration reads; the real table has more
const CARDS_TABLE = 'CREATE TABLE cards (id TEXT PRIMARY KEY NOT NULL, word TEXT NOT NULL, definition TEXT NOT NULL)'

interface MigratedRow {
  categories: string
  classified_at: string | null
}

function readRow(sqlite: Database.Database, id: string): MigratedRow {
  return sqlite.prepare('SELECT categories, classified_at FROM cards WHERE id = ?').get(id) as MigratedRow
}

describe('applyCategoriesMigration', () => {
  let sqlite: Database.Database

  beforeEach(() => {
    sqlite = new Database(':memory:')
    sqlite.prepare(CARDS_TABLE).run()
    const insert = sqlite.prepare('INSERT INTO cards (id, word, definition) VALUES (?, ?, ?)')
    insert.run('phrasal', 'pass out', 'потерять сознание')
    insert.run('formal', 'affluent', 'богатый (формально)')
    insert.run('idiom', 'out of the blue', 'неожиданно')
  })

  it('fills categories from the rules and leaves cards unclassified', () => {
    applyCategoriesMigration(sqlite)

    expect(readRow(sqlite, 'phrasal')).toEqual({ categories: '["Phrasal Verbs"]', classified_at: null })
    expect(readRow(sqlite, 'formal').categories).toBe('["Formal"]')
    expect(readRow(sqlite, 'idiom').categories).toBe('["General"]')
  })

  it('does not touch categories on a second run', () => {
    applyCategoriesMigration(sqlite)
    sqlite.prepare('UPDATE cards SET categories = ? WHERE id = ?').run('["Idioms & Expressions"]', 'idiom')

    applyCategoriesMigration(sqlite)

    expect(readRow(sqlite, 'idiom').categories).toBe('["Idioms & Expressions"]')
  })
})
