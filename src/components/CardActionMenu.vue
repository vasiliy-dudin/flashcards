<template>
  <wa-dropdown
    ref="dropdownEl"
    :size="size"
    placement="bottom-end"
    @wa-select="onSelect"
    @wa-after-hide="showDeleteConfirm = false"
  >
    <wa-button slot="trigger" :size="size" :appearance="appearance">
      <wa-icon name="ellipsis-vertical" label="Card actions" />
    </wa-button>

    <template v-if="showDeleteConfirm">
      <h3 class="card-action-menu__confirm-text">Delete this card?</h3>
      <wa-dropdown-item :value="MENU_ACTION.cancelDelete">Cancel</wa-dropdown-item>
      <wa-dropdown-item :value="MENU_ACTION.confirmDelete" variant="danger" :disabled="isDeleting">
        {{ isDeleting ? 'Deleting…' : 'Confirm' }}
      </wa-dropdown-item>
    </template>
    <template v-else>
      <template v-if="showEdit">
        <wa-dropdown-item :value="MENU_ACTION.edit">Edit</wa-dropdown-item>
        <wa-divider />
      </template>
      <wa-dropdown-item :value="MENU_ACTION.toggleReview" :disabled="isUpdating">
        {{ card.inReview ? 'Remove from review' : 'Send to review' }}
      </wa-dropdown-item>
      <wa-dropdown-item v-if="card.inReview" :value="MENU_ACTION.resetProgress" :disabled="isUpdating">
        Reset progress
      </wa-dropdown-item>
      <wa-dropdown-item :value="MENU_ACTION.toggleArchive" :disabled="isUpdating">
        {{ card.archived ? 'Unarchive' : 'Archive' }}
      </wa-dropdown-item>
      <wa-dropdown-item :value="MENU_ACTION.generateContent" :disabled="isUpdating">
        {{ card.aiExample ? 'Regenerate AI data' : 'Generate AI data' }}
      </wa-dropdown-item>
      <wa-dropdown-item :value="MENU_ACTION.classify" :disabled="isClassifying">
        {{ card.classifiedAt ? 'Reclassify with AI' : 'Classify with AI' }}
      </wa-dropdown-item>
      <wa-divider />
      <wa-dropdown-item :value="MENU_ACTION.delete" variant="danger" :disabled="isUpdating">Delete</wa-dropdown-item>
    </template>
  </wa-dropdown>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import WaDropdown from '@awesome.me/webawesome/dist/components/dropdown/dropdown.js'
import WaDropdownItem from '@awesome.me/webawesome/dist/components/dropdown-item/dropdown-item.js'
import { WaSelectEvent } from '@awesome.me/webawesome/dist/events/select.js'
import type { Card } from '../types'
import {
  updateCard as updateCardApi,
  deleteCard as deleteCardApi,
  generateContent as generateContentApi,
  resetProgress as resetProgressApi,
} from '../api/cards'
import { classifyCard } from '../lib/card-classification'
import { useCardsStore } from '../stores/cards'
import { useTagsStore } from '../stores/tags'
import { useSettingsStore } from '../stores/settings'

const MENU_ACTION = {
  edit: 'edit',
  toggleReview: 'toggle-review',
  resetProgress: 'reset-progress',
  toggleArchive: 'toggle-archive',
  generateContent: 'generate-content',
  classify: 'classify',
  delete: 'delete',
  cancelDelete: 'cancel-delete',
  confirmDelete: 'confirm-delete',
} as const

const { card, showEdit = true, size = 's', appearance = 'outlined' } = defineProps<{
  card: Card
  showEdit?: boolean
  size?: 's' | 'm'
  /** Plain where it sits next to other plain icon buttons (card previews, table rows). */
  appearance?: 'outlined' | 'plain'
}>()
const emit = defineEmits<{
  edit: []
  deleted: []
  updated: [card: Card]
}>()

const cardsStore = useCardsStore()
const tagsStore = useTagsStore()
const settingsStore = useSettingsStore()

const showDeleteConfirm = ref(false)
const isUpdating = ref(false)
const isDeleting = ref(false)
const dropdownEl = ref<WaDropdown | null>(null)
const isClassifying = computed<boolean>(() => cardsStore.pendingClassificationIds.has(card.id))

function closeMenu(): void {
  if (dropdownEl.value) dropdownEl.value.open = false
}

/** Runs the picked action; delete asks for confirmation inside the still-open menu. */
function onSelect(event: Event): void {
  if (!(event instanceof WaSelectEvent)) return
  const item = event.detail.item
  if (!(item instanceof WaDropdownItem)) return
  switch (item.value) {
    case MENU_ACTION.edit:
      emit('edit')
      return
    case MENU_ACTION.toggleReview:
      void onToggleReview()
      return
    case MENU_ACTION.resetProgress:
      void onResetProgress()
      return
    case MENU_ACTION.toggleArchive:
      void onToggleArchive()
      return
    case MENU_ACTION.generateContent:
      void onGenerateContent()
      return
    case MENU_ACTION.classify:
      void onClassify()
      return
    case MENU_ACTION.delete:
      event.preventDefault()
      showDeleteConfirm.value = true
      return
    case MENU_ACTION.cancelDelete:
      event.preventDefault()
      showDeleteConfirm.value = false
      return
    case MENU_ACTION.confirmDelete:
      event.preventDefault()
      void handleDelete()
      return
  }
}

async function onToggleReview(): Promise<void> {
  if (isUpdating.value) return
  isUpdating.value = true
  try {
    const updated = await updateCardApi(card.id, { inReview: !card.inReview })
    cardsStore.updateCard(card.id, { inReview: updated.inReview })
    emit('updated', updated)
  } catch (err) {
    console.error('[CardActionMenu] toggleReview failed:', card.id, err)
  } finally {
    isUpdating.value = false
  }
}

async function onResetProgress(): Promise<void> {
  if (isUpdating.value) return
  isUpdating.value = true
  try {
    const updated = await resetProgressApi(card.id)
    cardsStore.updateCard(card.id, updated)
    emit('updated', updated)
  } catch (err) {
    console.error('[CardActionMenu] resetProgress failed:', card.id, err)
  } finally {
    isUpdating.value = false
  }
}

async function onToggleArchive(): Promise<void> {
  if (isUpdating.value) return
  isUpdating.value = true
  try {
    const updated = await updateCardApi(card.id, { archived: !card.archived })
    cardsStore.updateCard(card.id, { archived: updated.archived })
    emit('updated', updated)
  } catch (err) {
    console.error('[CardActionMenu] toggleArchive failed:', card.id, err)
  } finally {
    isUpdating.value = false
  }
}

async function onGenerateContent(): Promise<void> {
  if (isUpdating.value) return
  isUpdating.value = true
  cardsStore.startGenerating(card.id)
  const customPrompt = settingsStore.settings.aiPrompt.trim() || undefined
  try {
    const updated = await generateContentApi(card.id, customPrompt)
    cardsStore.updateCard(card.id, { dictionary: updated.dictionary, aiExample: updated.aiExample })
    emit('updated', updated)
  } catch (err) {
    console.error('[CardActionMenu] generateContent failed:', card.id, err)
  } finally {
    cardsStore.stopGenerating(card.id)
    isUpdating.value = false
  }
}

// An explicit request, so it also reclassifies a classified or manually edited card. It only updates the
// store: the reply comes seconds later, when an 'updated' event could replace a card the user moved on from.
async function onClassify(): Promise<void> {
  await classifyCard(card.id, true)
}

async function handleDelete(): Promise<void> {
  isDeleting.value = true
  try {
    await deleteCardApi(card.id)
    card.tags.forEach(tag => tagsStore.decrementTag(tag))
    cardsStore.removeCard(card.id)
    closeMenu()
    emit('deleted')
  } catch (err) {
    console.error('[CardActionMenu] delete failed:', card.id, err)
  } finally {
    isDeleting.value = false
  }
}

</script>

<style lang="scss" scoped>
.card-action-menu__confirm-text {
  padding: var(--wa-space-xs) var(--wa-space-s) var(--wa-space-2xs);
  font-size: var(--wa-font-size-2xs);
  font-weight: var(--wa-font-weight-normal);
  color: var(--wa-color-text-quiet);
}
</style>
