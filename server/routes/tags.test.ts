// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { db } from '../db/index.js'
import { cards } from '../db/schema.js'
import app from './tags.js'

function insertCard(id: string, tags: string[]): void {
  db.insert(cards).values({
    id, word: id, definition: 'перевод', examples: [], dictionary: { transcription: '', meanings: [] },
    aiExample: '', deckId: 'deck', tags, interval: 0, dueDate: '2099-01-01', createdAt: '2099-01-01',
    inReview: false, archived: false,
  }).run()
}

function readTags(id: string): string[] | undefined {
  return db.select().from(cards).where(eq(cards.id, id)).get()?.tags
}

async function deleteTag(query: string): Promise<Response> {
  return app.request(`/?${query}`, { method: 'DELETE' })
}

describe('DELETE /api/tags', () => {
  beforeEach(() => {
    db.delete(cards).run()
    insertCard('pv', ['Phrasal-verb', 'Health'])
    insertCard('get', ['Phrasal-verb/Get'])
    insertCard('other', ['Phrasal-verbose', 'Money'])
  })

  it('removes the tag and its nested tags and keeps the other tags and the cards', async () => {
    const res = await deleteTag(`name=${encodeURIComponent('Phrasal-verb')}`)

    expect(res.status).toBe(200)
    const body = await res.json() as { cards: { id: string; tags: string[] }[] }
    expect(body.cards.map(card => [card.id, card.tags])).toEqual([['pv', ['Health']], ['get', []]])
    expect(readTags('pv')).toEqual(['Health'])
    expect(readTags('get')).toEqual([])
    expect(readTags('other')).toEqual(['Phrasal-verbose', 'Money'])
  })

  it('removes only the nested tag when it is given', async () => {
    await deleteTag(`name=${encodeURIComponent('Phrasal-verb/Get')}`)

    expect(readTags('get')).toEqual([])
    expect(readTags('pv')).toEqual(['Phrasal-verb', 'Health'])
  })

  it('changes nothing for a tag no card has', async () => {
    const res = await deleteTag('name=Unknown')

    expect(await res.json()).toEqual({ cards: [] })
  })

  it.each(['', 'name=', 'name=%20'])('returns 400 for the query "%s"', async (query) => {
    const res = await deleteTag(query)

    expect(res.status).toBe(400)
  })
})
