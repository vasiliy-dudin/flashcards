import { eq, sql } from 'drizzle-orm'
import { isTagInTree } from '../../shared/tags.js'
import { db } from '../db/index.js'
import { cards } from '../db/schema.js'

type CardRow = typeof cards.$inferSelect

export interface TagRow {
  name: string
  cardCount: number
}

/** Returns every tag used on cards with its card count, sorted by name. */
export function listTags(): TagRow[] {
  // Derive tags from card data — avoids a separate tags table that can drift out of sync
  return db.all(sql`
    SELECT value as name, COUNT(*) as cardCount
    FROM cards, json_each(cards.tags)
    GROUP BY value
    ORDER BY value
  `) as TagRow[]
}

/** Returns the names of every tag used on cards, sorted. */
export function listTagNames(): string[] {
  return listTags().map(tag => tag.name)
}

/** Removes the tag and the tags nested under it from every card; returns the cards that changed. */
export function removeTagFromCards(name: string): CardRow[] {
  return db.transaction(tx => {
    const affected = tx.select().from(cards).all().filter(card => card.tags.some(tag => isTagInTree(tag, name)))
    return affected.map(card =>
      tx.update(cards)
        .set({ tags: card.tags.filter(tag => !isTagInTree(tag, name)) })
        .where(eq(cards.id, card.id))
        .returning()
        .get(),
    )
  })
}
