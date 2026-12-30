<template>
  <div v-if="selectedIds.size > 0" class="card-bulk-toolbar">
    <span class="card-bulk-toolbar__count">{{ selectedIds.size }} selected</span>
    <AppButton size="s" :disabled="isBulkLoading" @click="sendToReview">Send to review</AppButton>
    <AppButton size="s" :disabled="isBulkLoading" @click="removeFromReview">Remove from review</AppButton>
    <AppButton size="s" :disabled="isBulkLoading" @click="pendingConfirmation = 'reset'">Reset progress</AppButton>
    <AppButton size="s" :disabled="isBulkLoading" @click="generateAiData">Generate AI data</AppButton>
    <AppButton
      size="s"
      :disabled="isBulkLoading || isClassifying || !isOnline"
      title="Classify the selected cards that are not classified yet"
      @click="classifySelection(false)"
    >Classify with AI</AppButton>
    <AppButton
      size="s"
      :disabled="isBulkLoading || isClassifying || !isOnline"
      title="Classify all selected cards again, replacing their categories"
      @click="isConfirmingReclassify = true"
    >Reclassify with AI</AppButton>
    <AppButton variant="danger" size="s" :disabled="isBulkLoading" @click="pendingConfirmation = 'delete'">Delete</AppButton>
    <AppButton size="s" @click="selectedIds = new Set()">Clear</AppButton>
    <div v-if="isConfirmingReclassify" class="card-bulk-toolbar__confirm" role="alert">
      <span>Reclassify {{ countCards(selectedIds.size) }} with AI? Their categories are replaced, including ones you set by hand.</span>
      <AppButton size="s" @click="isConfirmingReclassify = false">Cancel</AppButton>
      <AppButton variant="brand" appearance="accent" size="s" @click="classifySelection(true)">Reclassify</AppButton>
    </div>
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
  <wa-callout v-if="bulkGenerateError" variant="danger" size="s">{{ bulkGenerateError }}</wa-callout>
  <wa-callout v-if="classifyProgress" variant="brand" size="s" role="status">
    <wa-spinner slot="icon" />
    Classifying with AI… {{ classifyProgress.done }} of {{ classifyProgress.total }} cards
  </wa-callout>
  <wa-callout v-else-if="classifySummary" :variant="classifySummary.variant" size="s">{{ classifySummary.text }}</wa-callout>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useBulkCardActions } from '../composables/useBulkCardActions'
import { useBulkClassify } from '../composables/useBulkClassify'
import { useOnline } from '../composables/useOnline'
import AppButton from './AppButton.vue'
import ConfirmDialog from './ConfirmDialog.vue'

const selectedIds = defineModel<Set<string>>('selectedIds', { required: true })

const { isOnline } = useOnline()
const {
  isBulkLoading,
  bulkGenerateError,
  sendToReview,
  removeFromReview,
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

const isConfirmingReclassify = ref(false)
/** Action waiting for the user's answer in a dialog, because it cannot be undone */
const pendingConfirmation = ref<'delete' | 'reset' | null>(null)

// A confirmation is for the selection it was asked about
watch(selectedIds, () => {
  isConfirmingReclassify.value = false
  pendingConfirmation.value = null
})

function runConfirmed(action: () => Promise<void>): void {
  pendingConfirmation.value = null
  void action()
}

function countCards(count: number): string {
  return `${count} card${count === 1 ? '' : 's'}`
}

// Runs in the background with its own progress line, so the selection is released right away
function classifySelection(force: boolean): void {
  const ids = [...selectedIds.value]
  isConfirmingReclassify.value = false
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

.card-bulk-toolbar__confirm {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--wa-space-xs);
  flex-basis: 100%;
  font-size: var(--wa-font-size-s);
}

.card-bulk-toolbar__count {
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-quiet);
  margin-right: var(--wa-space-xs);
}
</style>
