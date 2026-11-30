import { useCardsStore } from './stores/cards'
import { useSettingsStore } from './stores/settings'
import { useDecksStore } from './stores/decks'
import { useTagsStore } from './stores/tags'
import { fetchAllCards, fetchNewCardsIntroducedSince } from './api/cards'
import { fetchAllDecks } from './api/decks'
import { fetchAllTags } from './api/tags'
import { loadCards, loadDecks, loadTags } from './lib/offline-store'
import { startOfLocalDay } from './utils/localDay'

/** Fetches all cards, decks, and tags from the server and populates the stores. */
export async function loadAllData(): Promise<void> {
  const [cards, decks, tags] = await Promise.all([
    fetchAllCards(),
    fetchAllDecks(),
    fetchAllTags(),
  ])
  useCardsStore().setCards(cards)
  useDecksStore().setDecks(decks)
  useTagsStore().setTags(tags)
  await Promise.all([loadSharedSettings(), loadNewCardsIntroducedToday()])
}

// Cards are usable with the cached settings, so a failure here must not block loading
async function loadSharedSettings(): Promise<void> {
  try {
    await useSettingsStore().loadSharedSettings()
  } catch (err) {
    console.error('[loadAllData] Failed to load shared settings; using the copy cached on this device:', err)
  }
}

// Only the daily new-card limit depends on this count, so a failure must not block loading the cards
async function loadNewCardsIntroducedToday(): Promise<void> {
  const now = new Date()
  try {
    useCardsStore().setNewCardsIntroducedToday(await fetchNewCardsIntroducedSince(startOfLocalDay(now)), now)
  } catch (err) {
    console.error('[loadAllData] Failed to load new cards introduced today; the daily limit counts from zero:', err)
  }
}

/** Loads all cards, decks, and tags from the local IndexedDB cache and populates the stores. */
export async function loadAllDataOffline(): Promise<void> {
  const [cards, decks, tags] = await Promise.all([loadCards(), loadDecks(), loadTags()])
  useCardsStore().setCards(cards)
  useDecksStore().setDecks(decks)
  useTagsStore().setTags(tags)
}
