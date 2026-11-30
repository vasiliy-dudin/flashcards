<template>
  <main class="tag-view">
    <header class="tag-view__header">
      <h2 class="tag-view__title">{{ tagName }}</h2>
      <div class="tag-view__toolbar">
        <AppButton
          size="s"
          :active="settingsStore.settings.showTranslation"
          title="Toggle translation"
          @click="settingsStore.updateSettings({ showTranslation: !settingsStore.settings.showTranslation })"
        ><wa-icon name="language" label="Show translation" /></AppButton>
        <SortSelect v-model="sortValue" />
        <ViewToggle :model-value="viewMode" @update:model-value="uiStore.setViewMode" />
        <AppButton
          variant="brand"
          appearance="accent"
          size="s"
          :disabled="!isOnline"
          :title="!isOnline ? 'Not available offline' : undefined"
          @click="showAddModal = true"
        ><wa-icon slot="start" name="plus" />Add card</AppButton>
      </div>
    </header>

    <div class="tag-view__filters">
      <SearchInput v-model="searchText" placeholder="Search cards…" />
      <AppButton
        size="s"
        :active="showArchived"
        title="Show archived cards"
        @click="showArchived = !showArchived"
      >Archived</AppButton>
    </div>

    <p class="tag-view__count">
      {{ filteredCards.length }} card{{ filteredCards.length !== 1 ? 's' : '' }}
    </p>

    <div v-if="selectedIds.size > 0" class="tag-view__bulk-toolbar">
      <span class="tag-view__bulk-count">{{ selectedIds.size }} selected</span>
      <AppButton size="s" :disabled="isBulkLoading" @click="bulkSendToReview">Send to review</AppButton>
      <AppButton size="s" :disabled="isBulkLoading" @click="bulkRemoveFromReview">Remove from review</AppButton>
      <AppButton size="s" :disabled="isBulkLoading" @click="bulkResetProgress">Reset progress</AppButton>
      <AppButton size="s" :disabled="isBulkLoading" @click="bulkGenerateExamples">Generate AI data</AppButton>
      <AppButton variant="danger" size="s" :disabled="isBulkLoading" @click="bulkDelete">Delete</AppButton>
      <AppButton size="s" @click="selectedIds = new Set()">Clear</AppButton>
    </div>
    <wa-callout v-if="bulkGenerateError" variant="danger" size="s">{{ bulkGenerateError }}</wa-callout>

    <CardGrid v-if="viewMode === 'grid'" :cards="sortedFilteredCards" v-model:selectedIds="selectedIds" @open="selectedCard = $event" />
    <CardTable v-else :cards="sortedFilteredCards" v-model:selectedIds="selectedIds" @open="selectedCard = $event" />
    <CardDetailModal v-if="selectedCard" :model-value="true" :card="selectedCard" @update:model-value="selectedCard = null" @card-updated="selectedCard = $event" />
    <AddCardModal v-if="showAddModal" v-model="showAddModal" deck-id="" :initial-tags="[tagName]" />
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Card, SortValue } from '../types'
import { sortCards } from '../utils/sortCards'
import { storeToRefs } from 'pinia'
import { useRoute } from 'vue-router'
import { useCardsStore } from '../stores/cards'
import { useTagsStore } from '../stores/tags'
import { useUiStore } from '../stores/ui'
import { useSettingsStore } from '../stores/settings'
import {
  updateCard as updateCardApi,
  deleteCard as deleteCardApi,
  regenerateExample as regenerateExampleApi,
  generateContent as generateContentApi,
  resetProgress as resetProgressApi,
} from '../api/cards'
import CardGrid from '../components/CardGrid.vue'
import CardTable from '../components/CardTable.vue'
import AddCardModal from '../components/AddCardModal.vue'
import CardDetailModal from '../components/CardDetailModal.vue'
import ViewToggle from '../components/ViewToggle.vue'
import SortSelect from '../components/SortSelect.vue'
import SearchInput from '../components/SearchInput.vue'
import AppButton from '../components/AppButton.vue'
import { useOnline } from '../composables/useOnline'

const route = useRoute()
const { isOnline } = useOnline()
const tagName = computed<string>(() => {
  const name = route.params.name
  const raw = Array.isArray(name) ? name[0] : name
  return decodeURIComponent(raw)
})

const cardsStore = useCardsStore()
const tagsStore = useTagsStore()
const uiStore = useUiStore()
const settingsStore = useSettingsStore()
const { viewMode } = storeToRefs(uiStore)

const searchText = ref('')
const showAddModal = ref(false)
const showArchived = ref(false)
const selectedCard = ref<Card | null>(null)
const selectedIds = ref<Set<string>>(new Set())
const isBulkLoading = ref(false)
const bulkGenerateError = ref('')

async function bulkUpdate(patch: Partial<Card>): Promise<void> {
  if (isBulkLoading.value) return
  isBulkLoading.value = true
  const ids = [...selectedIds.value]
  try {
    await Promise.all(ids.map(id => updateCardApi(id, patch)))
    ids.forEach(id => cardsStore.updateCard(id, patch))
    selectedIds.value = new Set()
  } catch (err) {
    console.error('[TagView] Bulk update failed:', err)
  } finally {
    isBulkLoading.value = false
  }
}

async function bulkDelete(): Promise<void> {
  if (isBulkLoading.value) return
  isBulkLoading.value = true
  const ids = [...selectedIds.value]
  const toDelete = ids.map(id => cardsStore.getCardById(id)).filter((c): c is Card => c !== undefined)
  try {
    await Promise.all(ids.map(id => deleteCardApi(id)))
    toDelete.forEach(card => {
      card.tags.forEach(tag => tagsStore.decrementTag(tag))
      cardsStore.removeCard(card.id)
    })
    selectedIds.value = new Set()
  } catch (err) {
    console.error('[TagView] Bulk delete failed:', err)
  } finally {
    isBulkLoading.value = false
  }
}

function bulkSendToReview(): Promise<void> { return bulkUpdate({ inReview: true }) }
function bulkRemoveFromReview(): Promise<void> { return bulkUpdate({ inReview: false }) }
async function bulkResetProgress(): Promise<void> {
  if (isBulkLoading.value) return
  isBulkLoading.value = true
  const ids = [...selectedIds.value]
  try {
    const updatedCards = await Promise.all(ids.map(id => resetProgressApi(id)))
    updatedCards.forEach(card => cardsStore.updateCard(card.id, card))
    selectedIds.value = new Set()
  } catch (err) {
    console.error('[TagView] Bulk reset progress failed:', err)
  } finally {
    isBulkLoading.value = false
  }
}

async function bulkGenerateExamples(): Promise<void> {
  if (isBulkLoading.value) return
  isBulkLoading.value = true
  const ids = [...selectedIds.value]
  ids.forEach(id => cardsStore.startGenerating(id))
  const customPrompt = settingsStore.settings.aiPrompt.trim() || undefined
  try {
    const results = await Promise.allSettled(ids.map(id => {
      const card = cardsStore.getCardById(id)
      return card?.aiExample ? regenerateExampleApi(id, customPrompt) : generateContentApi(id, customPrompt)
    }))
    let failureCount = 0
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        const card = result.value
        cardsStore.updateCard(card.id, { dictionary: card.dictionary, aiExample: card.aiExample })
      } else {
        failureCount++
        console.error('[TagView] Bulk generate failed for card:', ids[index], result.reason)
      }
    })
    if (failureCount > 0) {
      bulkGenerateError.value = `${failureCount} of ${ids.length} card${ids.length === 1 ? '' : 's'} failed to generate. See console for details.`
    } else {
      bulkGenerateError.value = ''
    }
    selectedIds.value = new Set()
  } finally {
    ids.forEach(id => cardsStore.stopGenerating(id))
    isBulkLoading.value = false
  }
}

const tagCards = computed(() =>
  cardsStore.cards.filter(card =>
    card.tags.some(t => t === tagName.value || t.startsWith(tagName.value + '/'))
  )
)

const filteredCards = computed(() => {
  const q = searchText.value.toLowerCase()
  return tagCards.value.filter(c => {
    if (c.archived !== showArchived.value) return false
    return q === '' || c.word.toLowerCase().includes(q)
  })
})

const sortValue = ref<SortValue>('createdAt:desc')

const sortedFilteredCards = computed(() => sortCards(filteredCards.value, sortValue.value))
</script>

<style lang="scss" scoped>
.tag-view {
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-m);
  padding: var(--wa-space-xl);
  height: 100%;
  overflow-y: auto;
}

.tag-view__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--wa-space-m);
}

.tag-view__title {
  font-size: var(--wa-font-size-xl);
  font-weight: var(--wa-font-weight-bold);
}

.tag-view__toolbar {
  display: flex;
  align-items: center;
  gap: var(--wa-space-s);
}

.tag-view__filters {
  display: flex;
  align-items: center;
  gap: var(--wa-space-s);
}

.tag-view__count {
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-quiet);
}

.tag-view__bulk-count {
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-quiet);
  margin-right: var(--wa-space-xs);
}

.tag-view__bulk-toolbar {
  display: flex;
  align-items: center;
  gap: var(--wa-space-xs);
  flex-wrap: wrap;
  padding: var(--wa-space-xs) var(--wa-space-s);
  background-color: var(--wa-color-neutral-fill-quiet);
  border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  border-radius: var(--wa-border-radius-m);
}

@media (max-width: #{$bp-mobile}) {
  .tag-view {
    padding: var(--wa-space-m);
  }

  .tag-view__header {
    flex-direction: column;
    align-items: flex-start;
  }

  .tag-view__toolbar {
    width: 100%;
    flex-wrap: wrap;
  }

  .tag-view__filters {
    flex-wrap: wrap;
  }
}
</style>
