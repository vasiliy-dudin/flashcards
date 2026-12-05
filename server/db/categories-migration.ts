import type Database from 'better-sqlite3'
import { categorizeByRules } from '../../shared/category-rules.js'

interface CardTextRow {
  id: string
  word: string
  definition: string
}

/** Adds the categories and classified_at columns and fills categories from the rules for existing cards. */
export function applyCategoriesMigration(connection: Database.Database): void {
  const columns = connection.prepare("PRAGMA table_info('cards')").all() as Array<{ name: string }>
  if (!columns.some(c => c.name === 'classified_at')) {
    connection.prepare('ALTER TABLE cards ADD COLUMN classified_at TEXT').run()
    console.log('[db] Applied classified_at column via startup patch')
  }
  if (columns.some(c => c.name === 'categories')) return

  // Replaces the single, never-used "category" column: a card can have several categories
  connection.prepare("ALTER TABLE cards ADD COLUMN categories TEXT NOT NULL DEFAULT '[]'").run()
  const rows = connection.prepare('SELECT id, word, definition FROM cards').all() as CardTextRow[]
  const update = connection.prepare('UPDATE cards SET categories = ? WHERE id = ?')
  connection.transaction(() => {
    for (const row of rows) update.run(JSON.stringify(categorizeByRules(row.word, row.definition)), row.id)
  })()
  console.log(`[db] Applied categories column via startup patch, ${rows.length} cards categorized by rules`)
}
