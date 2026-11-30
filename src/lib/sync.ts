import { fetchAllCards } from '../api/cards'
import { fetchAllDecks } from '../api/decks'
import { fetchAllTags } from '../api/tags'
import { db } from './offline-store'
import { LAST_SYNCED_KEY } from './sync-constants'

export { FLUSH_REVIEWS_SYNC_TAG, LAST_SYNCED_KEY } from './sync-constants'

const AUDIO_CACHE_NAME = 'audio-v1'

export interface DownloadResult {
  audioMissed: number
}

export async function downloadAll(onProgress?: (done: number, total: number) => void): Promise<DownloadResult> {
  const [cards, decks, tags] = await Promise.all([fetchAllCards(), fetchAllDecks(), fetchAllTags()])

  await db.transaction('rw', [db.cards, db.decks, db.tags], async () => {
    await Promise.all([db.cards.clear(), db.decks.clear(), db.tags.clear()])
    await Promise.all([db.cards.bulkPut(cards), db.decks.bulkPut(decks), db.tags.bulkPut(tags)])
  })

  const audioUrls = cards.map((c) => c.audioUrl).filter((url): url is string => url !== null)
  let audioMissed = 0

  if ('caches' in globalThis && audioUrls.length > 0) {
    const cache = await caches.open(AUDIO_CACHE_NAME)
    let done = 0
    for (const url of audioUrls) {
      try {
        const existing = await cache.match(url)
        if (!existing) await cache.add(url)
      } catch {
        audioMissed++
      }
      done += 1
      onProgress?.(done, audioUrls.length)
    }
  }

  localStorage.setItem(LAST_SYNCED_KEY, new Date().toISOString())
  return { audioMissed }
}
