import type { Card, Tag } from '../types'
import { apiFetch } from './fetch'

export async function fetchAllTags(): Promise<Tag[]> {
  const res = await apiFetch('/api/tags')
  if (!res.ok) throw new Error(`Failed to fetch tags: ${res.status}`)
  return res.json() as Promise<Tag[]>
}

function isCardListResponse(value: unknown): value is { cards: Card[] } {
  return typeof value === 'object' && value !== null && Array.isArray((value as { cards?: unknown }).cards)
}

/** Removes the tag and the tags nested under it from every card; returns the cards that changed. */
export async function deleteTag(name: string): Promise<Card[]> {
  const res = await apiFetch(`/api/tags?name=${encodeURIComponent(name)}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(`Failed to delete tag: ${res.status}`)
  const body: unknown = await res.json()
  if (!isCardListResponse(body)) throw new Error('Tag deletion response has an unexpected shape')
  return body.cards
}
