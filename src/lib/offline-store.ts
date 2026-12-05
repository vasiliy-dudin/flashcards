import Dexie, { type Table } from 'dexie'

import type { FsrsGrade } from '../../shared/fsrs'
import type { Card, Deck, Tag } from '../types'

/** Offline review queued by app versions before server-side scheduling: it carries a client-computed schedule. */
export interface LegacyPendingReview {
  id: string
  cardId: string
  interval: number
  dueDate: string
  reviewedAt: string
  stability?: number | null
  difficulty?: number | null
}

/** Offline review the server schedules from the rating when it syncs; id doubles as the server review id. */
export interface RatedPendingReview {
  id: string
  cardId: string
  reviewedAt: string
  rating: FsrsGrade
  timeZone: string
}

export type PendingReview = LegacyPendingReview | RatedPendingReview

class FlashcardsDb extends Dexie {
  cards!: Table<Card>
  decks!: Table<Deck>
  tags!: Table<Tag>
  pendingReviews!: Table<PendingReview>

  constructor() {
    super('flashcards-offline')
    this.version(1).stores({
      cards: 'id, deckId, dueDate',
      decks: 'id',
      tags: 'name',
      pendingReviews: 'id, cardId',
    })
  }
}

export const db = new FlashcardsDb()

export async function saveCards(cards: Card[]): Promise<void> {
  await db.cards.bulkPut(cards)
}

/** A card as an older app version may have cached it, before categories existed. */
type CachedCard = Omit<Card, 'categories' | 'classifiedAt'> & Partial<Pick<Card, 'categories' | 'classifiedAt'>>

/** Returns the cached cards; ones cached before categories existed get none, until the next download. */
export async function loadCards(): Promise<Card[]> {
  const cached: CachedCard[] = await db.cards.toArray()
  return cached.map(card => ({ ...card, categories: card.categories ?? [], classifiedAt: card.classifiedAt ?? null }))
}

export async function saveDecks(decks: Deck[]): Promise<void> {
  await db.decks.bulkPut(decks)
}

export async function loadDecks(): Promise<Deck[]> {
  return db.decks.toArray()
}

export async function saveTags(tags: Tag[]): Promise<void> {
  await db.tags.bulkPut(tags)
}

export async function loadTags(): Promise<Tag[]> {
  return db.tags.toArray()
}

export async function addPendingReview(review: RatedPendingReview): Promise<void> {
  await db.pendingReviews.add(review)
}

export async function loadPendingReviews(): Promise<PendingReview[]> {
  return db.pendingReviews.toArray()
}

export async function deletePendingReviews(ids: string[]): Promise<void> {
  await db.pendingReviews.bulkDelete(ids)
}
