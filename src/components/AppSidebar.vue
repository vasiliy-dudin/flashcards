<template>
  <nav class="sidebar" :class="{ 'sidebar--mobile-open': uiStore.sidebarOpen }">
    <div class="sidebar__search" @focusout="onSearchFocusOut">
      <SearchInput v-model="searchQuery" class="sidebar__search-input" placeholder="Search cards…" />
      <ul v-if="searchResults.length > 0" class="sidebar__search-results">
        <li v-for="card in searchResults" :key="card.id">
          <button class="sidebar__search-result" @click="selectResult(card)">
            <span class="sidebar__search-result-word">{{ card.word }}</span>
            <span class="sidebar__search-result-deck">{{ deckNameById.get(card.deckId) ?? '' }}</span>
          </button>
        </li>
      </ul>
    </div>

    <section class="sidebar__section">
      <router-link to="/" class="sidebar__nav-item">
        <wa-icon library="outline" name="refresh-cw" />Review
        <wa-badge v-if="inboxTotalCount > 0" class="sidebar__count" variant="neutral" appearance="filled" pill>
          {{ inboxDueCount }} of {{ inboxTotalCount }}
        </wa-badge>
      </router-link>
    </section>

    <section class="sidebar__section">
      <div class="sidebar__section-header">
        <p class="section-label sidebar__section-title">Decks</p>
        <AppButton appearance="plain" size="s" @click="showCreateDeckModal = true">
          <wa-icon name="plus" label="New deck" />
        </AppButton>
      </div>
      <ul class="sidebar__list">
        <DeckItem
          v-for="deck in decks"
          :key="deck.id"
          :deck="deck"
          :card-count="cardCountByDeckId.get(deck.id) ?? 0"
          @rename="onRenameDeck(deck.id)"
          @delete="onDeleteDeck(deck.id)"
        />
        <li v-if="decks.length === 0">
          <AppButton class="sidebar__cta" variant="brand" appearance="plain" size="s" @click="showCreateDeckModal = true">
            <wa-icon slot="start" name="plus" />
            Create your first deck
          </AppButton>
        </li>
      </ul>
      <wa-callout v-if="renameError" class="sidebar__error" variant="danger" size="s">{{ renameError }}</wa-callout>
      <div v-if="deletingDeckId !== null" class="sidebar__delete-confirm">
        <span>Delete "{{ decksStore.getDeckById(deletingDeckId)?.name }}"?</span>
        <div class="sidebar__delete-confirm-actions">
          <AppButton size="s" @click="deletingDeckId = null">Cancel</AppButton>
          <AppButton variant="danger" appearance="accent" size="s" @click="handleDeleteConfirm">Yes</AppButton>
        </div>
      </div>
      <wa-callout v-if="deleteError" class="sidebar__error" variant="danger" size="s">{{ deleteError }}</wa-callout>
    </section>

    <CreateDeckModal v-if="showCreateDeckModal" v-model="showCreateDeckModal" />
    <RenameDeckModal
      v-if="renamingDeckId !== null"
      :current-name="decksStore.getDeckById(renamingDeckId)?.name ?? ''"
      @confirm="handleRenameConfirm"
      @cancel="renamingDeckId = null"
    />

    <section class="sidebar__section">
      <p class="section-label sidebar__section-title">Tags</p>
      <ul class="sidebar__list">
        <li v-for="node in tagTreeNodes" :key="node.path">
          <router-link
            :to="`/tag/${encodeURIComponent(node.path)}`"
            class="sidebar__nav-item sidebar__tag-item"
            :style="{ paddingLeft: `calc(var(--wa-space-m) * ${BASE_INDENT_LEVELS + node.depth})` }"
          >
            <wa-icon library="outline" name="tag" /><span>{{ node.label }}</span>
            <wa-badge class="sidebar__count" variant="neutral" appearance="filled" pill>{{ node.cardCount }}</wa-badge>
          </router-link>
        </li>
        <li v-if="tagTreeNodes.length === 0" class="sidebar__empty">No tags yet</li>
      </ul>
    </section>

    <p v-if="!isOnline" class="sidebar__offline-banner">You're offline</p>

    <div class="sidebar__footer">
      <router-link to="/settings" class="sidebar__nav-item"><wa-icon library="outline" name="settings" />Settings</router-link>
    </div>

    <CardDetailModal
      v-if="selectedCard"
      :model-value="true"
      :card="selectedCard"
      @update:model-value="selectedCard = null"
      @card-updated="selectedCard = $event"
    />
  </nav>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useDecksStore } from '../stores/decks'
import { useUiStore } from '../stores/ui'
import { useTagsStore } from '../stores/tags'
import { useCardsStore } from '../stores/cards'
import { useSettingsStore } from '../stores/settings'
import type { Card } from '../types'
import { renameDeck, deleteDeck } from '../api/decks'
import { buildReviewQueue } from '../utils/buildReviewQueue'
import { sessionSize } from '../utils/reviewSession'
import CreateDeckModal from './CreateDeckModal.vue'
import DeckItem from './DeckItem.vue'
import RenameDeckModal from './RenameDeckModal.vue'
import SearchInput from './SearchInput.vue'
import CardDetailModal from './CardDetailModal.vue'
import AppButton from './AppButton.vue'
import { useOnline } from '../composables/useOnline'

interface TagTreeNode {
  path: string
  label: string
  depth: number
  cardCount: number
}

const { isOnline } = useOnline()

const BASE_INDENT_LEVELS = 1
const MAX_SEARCH_RESULTS = 10

const showCreateDeckModal = ref(false)
const renamingDeckId = ref<string | null>(null)
const renameError = ref('')
const deletingDeckId = ref<string | null>(null)
const deleteError = ref('')
const searchQuery = ref('')
const selectedCard = ref<Card | null>(null)

const route = useRoute()
const router = useRouter()
const uiStore = useUiStore()

const decksStore = useDecksStore()
const cardsStore = useCardsStore()
const { decks } = storeToRefs(decksStore)
const { tags } = storeToRefs(useTagsStore())
const { cards } = storeToRefs(cardsStore)
const { settings } = storeToRefs(useSettingsStore())

const inboxDueCount = computed(() => {
  const now = new Date()
  return sessionSize(buildReviewQueue(cards.value, now, settings.value, cardsStore.newCardsIntroducedToday(now)))
})
const inboxTotalCount = computed(() =>
  cards.value.filter(c => c.inReview).length
)

const deckNameById = computed(() => new Map(decks.value.map(d => [d.id, d.name])))

// Archived cards are hidden in the deck view by default, so the badge counts only visible ones
const cardCountByDeckId = computed<Map<string, number>>(() => {
  const counts = new Map<string, number>()
  cards.value.forEach(card => {
    if (!card.archived) counts.set(card.deckId, (counts.get(card.deckId) ?? 0) + 1)
  })
  return counts
})

const tagTreeNodes = computed<TagTreeNode[]>(() =>
  [...tags.value]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(tag => ({
      path: tag.name,
      label: tag.name.split('/').at(-1) ?? tag.name,
      depth: tag.name.split('/').length - 1,
      cardCount: tag.cardCount,
    }))
)

const searchResults = computed<Card[]>(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return []
  return cards.value
    .filter(c => c.word.toLowerCase().includes(q) || c.definition.toLowerCase().includes(q))
    .slice(0, MAX_SEARCH_RESULTS)
})

function selectResult(card: Card): void {
  selectedCard.value = card
  searchQuery.value = ''
}

function onRenameDeck(id: string): void {
  renameError.value = ''
  deleteError.value = ''
  deletingDeckId.value = null
  renamingDeckId.value = id
}

async function handleRenameConfirm(newName: string): Promise<void> {
  const id = renamingDeckId.value
  if (!id) return
  try {
    await renameDeck(id, newName)
    decksStore.updateDeck(id, { name: newName })
    renamingDeckId.value = null
  } catch (err) {
    renameError.value = err instanceof Error ? err.message : 'Failed to rename deck.'
    renamingDeckId.value = null
    console.error('[AppSidebar] Deck rename failed:', id, err)
  }
}

function onDeleteDeck(id: string): void {
  deleteError.value = ''
  renameError.value = ''
  renamingDeckId.value = null
  deletingDeckId.value = id
}

async function handleDeleteConfirm(): Promise<void> {
  const id = deletingDeckId.value
  if (!id) return
  deletingDeckId.value = null
  try {
    await deleteDeck(id)
    cardsStore.setCards(cards.value.filter(c => c.deckId !== id))
    decksStore.removeDeck(id)
    if (route.path === `/deck/${id}`) {
      await router.push('/')
    }
  } catch (err) {
    deleteError.value = err instanceof Error ? err.message : 'Failed to delete deck.'
    console.error('[AppSidebar] Deck delete failed:', id, err)
  }
}

function onSearchFocusOut(e: FocusEvent): void {
  const container = e.currentTarget as HTMLElement
  const related = e.relatedTarget as Node | null
  if (!related || !container.contains(related)) {
    searchQuery.value = ''
  }
}
</script>

<style lang="scss" scoped>
nav {
  display: flex;
  flex-direction: column;
  min-height: 100%;
}

.sidebar__footer {
  margin-top: auto;
  border-top: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  padding-top: var(--wa-space-xs);
  padding-bottom: var(--wa-space-xs);
}

.sidebar__search {
  position: relative;
  padding: var(--wa-space-s) var(--wa-space-s) var(--wa-space-xs);
}

// Without an explicit width the input keeps its ~194px intrinsic size and overflows
// the sidebar as soon as a vertical scrollbar takes space from it
.sidebar__search-input {
  width: 100%;
}

.sidebar__search-results {
  position: absolute;
  top: 100%;
  left: var(--wa-space-s);
  right: var(--wa-space-s);
  z-index: var(--z-index-dropdown);
  background-color: var(--wa-color-surface-default);
  border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  border-radius: var(--wa-border-radius-m);
  box-shadow: var(--wa-shadow-m);
  list-style: none;
  // Room for about seven results before the list scrolls.
  max-height: 17.5rem;
  overflow-y: auto;
}

.sidebar__search-result {
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-3xs);
  width: 100%;
  text-align: left;
  padding: var(--wa-space-xs) var(--wa-space-s);
  background: transparent;
  border: none;
  cursor: pointer;
  transition: background-color var(--wa-transition-normal) var(--wa-transition-easing);
  &:hover { background-color: var(--wa-color-neutral-fill-quiet); }
}

.sidebar__search-result-word {
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-normal);
}

.sidebar__search-result-deck {
  font-size: var(--wa-font-size-2xs);
  color: var(--wa-color-text-quiet);
}

.sidebar__section {
  margin-top: var(--wa-space-m);
}

.sidebar__section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-right: var(--wa-space-xs);
}

.sidebar__section-title {
  padding: var(--wa-space-xs) var(--wa-space-m);
}

.sidebar__cta {
  margin-inline: var(--wa-space-xs);
}

.sidebar__list {
  list-style: none;
}

.sidebar__nav-item {
  display: flex;
  align-items: center;
  gap: var(--wa-space-xs);
  padding: var(--wa-space-xs) var(--wa-space-m);
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-normal);
  text-decoration: none;
  transition: background-color var(--wa-transition-normal) var(--wa-transition-easing);

  &:hover {
    background-color: var(--wa-color-neutral-fill-quiet);
  }

  &.router-link-exact-active {
    background-color: var(--wa-color-neutral-fill-quiet);
    color: var(--wa-color-brand-on-quiet);
  }
}

.sidebar__count {
  margin-left: auto;
}

.sidebar__empty {
  padding: var(--wa-space-xs) var(--wa-space-m);
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-quiet);
  font-style: italic;
}

.sidebar__offline-banner {
  margin: auto var(--wa-space-s) var(--wa-space-xs);
  padding: var(--wa-space-xs) var(--wa-space-s);
  font-size: var(--wa-font-size-2xs);
  color: var(--wa-color-text-quiet);
  background-color: var(--wa-color-neutral-fill-quiet);
  border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  border-radius: var(--wa-border-radius-s);
  text-align: center;
}

.sidebar__error {
  margin: var(--wa-space-xs) var(--wa-space-m);
}

.sidebar__delete-confirm {
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-xs);
  padding: var(--wa-space-xs) var(--wa-space-m);
  font-size: var(--wa-font-size-2xs);
  color: var(--wa-color-text-quiet);
}

.sidebar__delete-confirm-actions {
  display: flex;
  gap: var(--wa-space-xs);
}

@media (max-width: #{$bp-mobile}) {
  nav {
    position: fixed;
    top: 0;
    left: 0;
    height: 100%;
    z-index: var(--z-index-sidebar);
    transform: translateX(-100%);
    transition: transform var(--wa-transition-slow) var(--wa-transition-easing);
    box-shadow: var(--wa-shadow-m);
    overflow-y: auto;

    &.sidebar--mobile-open {
      transform: translateX(0);
    }
  }

  .sidebar__nav-item { min-height: var(--touch-target-size); }
}
</style>
