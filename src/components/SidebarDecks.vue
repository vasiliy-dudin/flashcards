<template>
  <section class="sidebar__section">
    <div class="sidebar__section-header">
      <p class="section-label sidebar__section-title">Decks</p>
      <AppButton appearance="plain" size="s" @click="showCreateDeckModal = true">
        <wa-icon name="plus" label="New deck" />
      </AppButton>
    </div>
    <ul class="sidebar__list">
      <DeckItem
        v-for="deck in decksStore.decks"
        :key="deck.id"
        :deck="deck"
        :card-count="cardCountByDeckId.get(deck.id) ?? 0"
        @rename="onRenameDeck(deck.id)"
        @delete="onDeleteDeck(deck.id)"
      />
      <li v-if="decksStore.decks.length === 0">
        <AppButton class="sidebar-decks__cta" variant="brand" appearance="plain" size="s" @click="showCreateDeckModal = true">
          <wa-icon slot="start" name="plus" />
          Create your first deck
        </AppButton>
      </li>
    </ul>
    <wa-callout v-if="renameError" class="sidebar__error" variant="danger" size="s">{{ renameError }}</wa-callout>
    <div v-if="deletingDeckId !== null" class="sidebar__confirm">
      <span>Delete "{{ decksStore.getDeckById(deletingDeckId)?.name }}"?</span>
      <div class="sidebar__confirm-actions">
        <AppButton size="s" @click="deletingDeckId = null">Cancel</AppButton>
        <AppButton variant="danger" appearance="accent" size="s" @click="handleDeleteConfirm">Yes</AppButton>
      </div>
    </div>
    <wa-callout v-if="deleteError" class="sidebar__error" variant="danger" size="s">{{ deleteError }}</wa-callout>

    <CreateDeckModal v-if="showCreateDeckModal" v-model="showCreateDeckModal" />
    <RenameDeckModal
      v-if="renamingDeckId !== null"
      :current-name="decksStore.getDeckById(renamingDeckId)?.name ?? ''"
      @confirm="handleRenameConfirm"
      @cancel="renamingDeckId = null"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { deleteDeck, renameDeck } from '../api/decks'
import { useCardsStore } from '../stores/cards'
import { useDecksStore } from '../stores/decks'
import AppButton from './AppButton.vue'
import CreateDeckModal from './CreateDeckModal.vue'
import DeckItem from './DeckItem.vue'
import RenameDeckModal from './RenameDeckModal.vue'

const route = useRoute()
const router = useRouter()
const decksStore = useDecksStore()
const cardsStore = useCardsStore()

const showCreateDeckModal = ref(false)
const renamingDeckId = ref<string | null>(null)
const renameError = ref('')
const deletingDeckId = ref<string | null>(null)
const deleteError = ref('')

// Archived cards are hidden in the deck view by default, so the badge counts only visible ones
const cardCountByDeckId = computed<Map<string, number>>(() => {
  const counts = new Map<string, number>()
  cardsStore.cards.forEach(card => {
    if (!card.archived) counts.set(card.deckId, (counts.get(card.deckId) ?? 0) + 1)
  })
  return counts
})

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
    console.error('[SidebarDecks] Deck rename failed:', id, err)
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
    cardsStore.setCards(cardsStore.cards.filter(card => card.deckId !== id))
    decksStore.removeDeck(id)
    if (route.path === `/deck/${id}`) {
      await router.push('/')
    }
  } catch (err) {
    deleteError.value = err instanceof Error ? err.message : 'Failed to delete deck.'
    console.error('[SidebarDecks] Deck delete failed:', id, err)
  }
}
</script>

<style lang="scss" scoped>
.sidebar-decks__cta {
  margin-inline: var(--wa-space-xs);
}
</style>
