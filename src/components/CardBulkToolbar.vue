<template>
  <div v-if="selectedIds.size > 0" class="card-bulk-toolbar">
    <span class="card-bulk-toolbar__count">{{ selectedIds.size }} selected</span>
    <AppButton
      v-for="action in visibleActions"
      :key="action.label"
      size="s"
      :variant="action.isDanger ? 'danger' : 'neutral'"
      :disabled="action.disabled"
      :title="action.title"
      @click="action.run"
    >{{ action.label }}</AppButton>
    <wa-dropdown v-if="menuActions.length > 0" size="s" placement="bottom-end" @wa-select="onMenuSelect">
      <wa-button slot="trigger" size="s" appearance="outlined" with-caret>More</wa-button>
      <wa-dropdown-item v-for="action in menuActions" :key="action.label" :value="action.label" :disabled="action.disabled">
        {{ action.label }}
      </wa-dropdown-item>
    </wa-dropdown>
    <AppButton size="s" appearance="plain" @click="selectedIds = new Set()">Clear</AppButton>
  </div>
  <ConfirmDialog
    v-if="pendingConfirmation === 'delete'"
    :label="`Delete ${countCards(selectedIds.size)}?`"
    confirm-label="Delete"
    @confirm="runConfirmed(deleteSelected)"
    @cancel="pendingConfirmation = null"
  >They will be removed permanently. This cannot be undone.</ConfirmDialog>
  <ConfirmDialog
    v-if="pendingConfirmation === 'reset'"
    :label="`Reset progress of ${countCards(selectedIds.size)}?`"
    confirm-label="Reset progress"
    @confirm="runConfirmed(resetProgress)"
    @cancel="pendingConfirmation = null"
  >They will become new again, and their intervals and due dates will start over. This cannot be undone.</ConfirmDialog>
  <ConfirmDialog
    v-if="pendingConfirmation === 'reclassify'"
    :label="`Reclassify ${countCards(selectedIds.size)} with AI?`"
    confirm-label="Reclassify"
    @confirm="classifySelection(true)"
    @cancel="pendingConfirmation = null"
  >Their categories will be replaced, including ones you set by hand.</ConfirmDialog>
  <MoveToDeckDialog
    v-if="pendingConfirmation === 'move'"
    :label="`Move ${countCards(selectedIds.size)} to a deck`"
    @move="deckId => runConfirmed(() => moveToDeck(deckId))"
    @cancel="pendingConfirmation = null"
  />
  <wa-callout v-if="bulkError" variant="danger" size="s" role="alert">{{ bulkError }}</wa-callout>
  <wa-callout v-if="classifyProgress" variant="brand" size="s" role="status">
    <wa-spinner slot="icon" />
    Classifying with AI… {{ classifyProgress.done }} of {{ classifyProgress.total }} cards
  </wa-callout>
  <wa-callout v-else-if="classifySummary" :variant="classifySummary.variant" size="s">{{ classifySummary.text }}</wa-callout>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import WaDropdownItem from '@awesome.me/webawesome/dist/components/dropdown-item/dropdown-item.js'
import { WaSelectEvent } from '@awesome.me/webawesome/dist/events/select.js'
import { useBulkCardActions } from '../composables/useBulkCardActions'
import { useBulkClassify } from '../composables/useBulkClassify'
import { useIsMobile } from '../composables/useIsMobile'
import { useOnline } from '../composables/useOnline'
import { useDecksStore } from '../stores/decks'
import { countCards } from '../utils/count-cards'
import AppButton from './AppButton.vue'
import ConfirmDialog from './ConfirmDialog.vue'
import MoveToDeckDialog from './MoveToDeckDialog.vue'

interface BulkAction {
  label: string
  title?: string
  disabled: boolean
  isDanger?: boolean
  /** Stays a button on a phone, where the other actions move to the More menu */
  isPrimary?: boolean
  run: () => void
}

const selectedIds = defineModel<Set<string>>('selectedIds', { required: true })

const { isOnline } = useOnline()
const isMobile = useIsMobile()
const decksStore = useDecksStore()
const {
  isBulkLoading,
  bulkError,
  sendToReview,
  removeFromReview,
  moveToDeck,
  resetProgress,
  generateAiData,
  deleteSelected,
} = useBulkCardActions(selectedIds)
const {
  progress: classifyProgress,
  summary: classifySummary,
  isRunning: isClassifying,
  classifySelected,
} = useBulkClassify()

/** Action waiting for the user's answer in a dialog: it cannot be undone, or needs a deck to move to */
const pendingConfirmation = ref<'delete' | 'reset' | 'reclassify' | 'move' | null>(null)

const actions = computed<BulkAction[]>(() => {
  const isBusy = isBulkLoading.value
  const cannotClassify = isBusy || isClassifying.value || !isOnline.value
  return [
    { label: 'Send to review', disabled: isBusy, isPrimary: true, run: sendToReview },
    { label: 'Remove from review', disabled: isBusy, run: removeFromReview },
    {
      label: 'Move to deck',
      title: decksStore.decks.length === 0 ? 'Create a deck first' : undefined,
      disabled: isBusy || decksStore.decks.length === 0,
      run: () => { pendingConfirmation.value = 'move' },
    },
    { label: 'Reset progress', disabled: isBusy, run: () => { pendingConfirmation.value = 'reset' } },
    { label: 'Generate AI data', disabled: isBusy, run: generateAiData },
    {
      label: 'Classify with AI',
      title: 'Classify the selected cards that are not classified yet',
      disabled: cannotClassify,
      run: () => classifySelection(false),
    },
    {
      label: 'Reclassify with AI',
      title: 'Classify all selected cards again, replacing their categories',
      disabled: cannotClassify,
      run: () => { pendingConfirmation.value = 'reclassify' },
    },
    { label: 'Delete', disabled: isBusy, isDanger: true, isPrimary: true, run: () => { pendingConfirmation.value = 'delete' } },
  ]
})
const visibleActions = computed<BulkAction[]>(() => actions.value.filter(action => !isMobile.value || action.isPrimary))
const menuActions = computed<BulkAction[]>(() => actions.value.filter(action => !visibleActions.value.includes(action)))

// A confirmation is for the selection it was asked about
watch(selectedIds, () => {
  pendingConfirmation.value = null
})

function onMenuSelect(event: Event): void {
  if (!(event instanceof WaSelectEvent)) return
  const item = event.detail.item
  if (!(item instanceof WaDropdownItem)) return
  menuActions.value.find(action => action.label === item.value)?.run()
}

function runConfirmed(action: () => Promise<void>): void {
  pendingConfirmation.value = null
  void action()
}

// Runs in the background with its own progress line, so the selection is released right away
function classifySelection(force: boolean): void {
  const ids = [...selectedIds.value]
  selectedIds.value = new Set()
  void classifySelected(ids, force)
}
</script>

<style lang="scss" scoped>
.card-bulk-toolbar {
  display: flex;
  align-items: center;
  gap: var(--wa-space-xs);
  flex-wrap: wrap;
  padding: var(--wa-space-xs) var(--wa-space-s);
  background-color: var(--wa-color-neutral-fill-quiet);
  border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  border-radius: var(--wa-border-radius-m);
}

.card-bulk-toolbar__count {
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-quiet);
  margin-right: var(--wa-space-xs);
}
</style>
