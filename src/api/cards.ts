import { currentTimeZone, type ReviewRequest } from '../lib/review-request'
import type { Card } from '../types'
import { apiFetch } from './fetch'

export async function fetchAllCards(): Promise<Card[]> {
  const res = await apiFetch('/api/cards')
  if (!res.ok) throw new Error(`Failed to fetch cards: ${res.status}`)
  return res.json() as Promise<Card[]>
}

/** Returns how many cards were answered for the first time since the given moment. */
export async function fetchNewCardsIntroducedSince(since: Date): Promise<number> {
  const res = await apiFetch(`/api/cards/new-introduced?since=${encodeURIComponent(since.toISOString())}`)
  if (!res.ok) throw new Error(`Failed to fetch new card count: ${res.status}`)
  const body: unknown = await res.json()
  const count = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).count : undefined
  // A non-numeric count would turn the daily limit into NaN and silently hide every new card
  if (typeof count !== 'number' || !Number.isFinite(count)) throw new Error('New card count response has no numeric count')
  return count
}

export async function createCard(card: Card): Promise<Card> {
  const res = await apiFetch('/api/cards', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(card),
  })
  if (!res.ok) throw new Error(`Failed to create card: ${res.status}`)
  return res.json() as Promise<Card>
}

export async function updateCard(id: string, patch: Partial<Card>): Promise<Card> {
  const res = await apiFetch(`/api/cards/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  })
  if (!res.ok) throw new Error(`Failed to update card ${id}: ${res.status}`)
  return res.json() as Promise<Card>
}

/** Sends a review to the server, which schedules the card; returns the updated card. */
export async function submitReview(id: string, request: ReviewRequest): Promise<Card> {
  const res = await apiFetch(`/api/cards/${id}/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })
  if (!res.ok) throw new Error(`Failed to save review for card ${id}: ${res.status}`)
  const body = await res.json() as { card: Card }
  return body.card
}

/** Makes the card New again on the server and logs the reset; returns the updated card. */
export async function resetProgress(id: string): Promise<Card> {
  const res = await apiFetch(`/api/cards/${id}/reset-progress`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ timeZone: currentTimeZone() }),
  })
  if (!res.ok) throw new Error(`Failed to reset progress for card ${id}: ${res.status}`)
  return res.json() as Promise<Card>
}

export interface ClassifyCardsResponse {
  /** Classified cards as the server saved them */
  cards: Card[]
  /** Requested cards that stay unclassified */
  failedIds: string[]
  /** User-facing reason when AI failed */
  error?: string
}

function isClassifyCardsResponse(value: unknown): value is ClassifyCardsResponse {
  if (typeof value !== 'object' || value === null) return false
  const body = value as Record<string, unknown>
  return Array.isArray(body.cards) && Array.isArray(body.failedIds) && (body.error === undefined || typeof body.error === 'string')
}

/** Classifies cards with AI on the server (already classified ones only when forced); returns the outcome. */
export async function classifyCards(ids: string[], force: boolean): Promise<ClassifyCardsResponse> {
  const res = await apiFetch('/api/cards/classify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, force }),
  })
  if (!res.ok) throw new Error(`Failed to classify cards: ${res.status}`)
  const body: unknown = await res.json()
  if (!isClassifyCardsResponse(body)) throw new Error('Classification response has an unexpected shape')
  return body
}

export async function deleteCard(id: string): Promise<void> {
  const res = await apiFetch(`/api/cards/${id}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(`Failed to delete card ${id}: ${res.status}`)
}

export async function regenerateExample(id: string, customPrompt?: string): Promise<Card> {
  const res = await apiFetch(`/api/cards/${id}/regenerate-example`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customPrompt }),
  })
  if (!res.ok) throw new Error(`Failed to regenerate example for card ${id}: ${res.status}`)
  return res.json() as Promise<Card>
}

export async function generateContent(id: string, customPrompt?: string): Promise<Card> {
  const res = await apiFetch(`/api/cards/${id}/generate-content`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customPrompt }),
  })
  if (!res.ok) throw new Error(`Failed to generate content for card ${id}: ${res.status}`)
  return res.json() as Promise<Card>
}
