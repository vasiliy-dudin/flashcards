/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching'
import { registerRoute } from 'workbox-routing'
import { CacheFirst, NetworkFirst } from 'workbox-strategies'

import { flushPendingReviews } from './lib/review-flush'
import { FLUSH_REVIEWS_SYNC_TAG } from './lib/sync-constants'

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>
}

interface SyncEvent extends ExtendableEvent {
  readonly tag: string
}

self.skipWaiting()

// Without it an open page keeps the old worker, and the page never reloads into the new build
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

registerRoute(
  ({ url }) => url.pathname.startsWith('/audio/'),
  new CacheFirst({ cacheName: 'audio-v1' })
)

registerRoute(
  ({ url }) => url.pathname.startsWith('/api/'),
  new NetworkFirst({ cacheName: 'api-cache' })
)

self.addEventListener('sync', (event) => {
  const syncEvent = event as SyncEvent
  if (syncEvent.tag === FLUSH_REVIEWS_SYNC_TAG) {
    syncEvent.waitUntil(flushReviews())
  }
})

// Rejecting makes the browser retry the sync later while reviews are still queued
async function flushReviews(): Promise<void> {
  const kept = await flushPendingReviews()
  if (kept > 0) throw new Error(`${kept} reviews still queued after sync`)
}
