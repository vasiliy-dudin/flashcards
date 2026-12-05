<template>
  <div v-if="selectedIds.size > 0" class="card-bulk-toolbar">
    <span class="card-bulk-toolbar__count">{{ selectedIds.size }} selected</span>
    <AppButton size="s" :disabled="isBulkLoading" @click="sendToReview">Send to review</AppButton>
    <AppButton size="s" :disabled="isBulkLoading" @click="removeFromReview">Remove from review</AppButton>
    <AppButton size="s" :disabled="isBulkLoading" @click="resetProgress">Reset progress</AppButton>
    <AppButton size="s" :disabled="isBulkLoading" @click="generateAiData">Generate AI data</AppButton>
    <AppButton
      size="s"
      :disabled="isBulkLoading || isClassifying || !isOnline"
      title="Classify the selected cards that are not classified yet"
      @click="classifySelection"
    >Classify with AI</AppButton>
    <AppButton variant="danger" size="s" :disabled="isBulkLoading" @click="deleteSelected">Delete</AppButton>
    <AppButton size="s" @click="selectedIds = new Set()">Clear</AppButton>
  </div>
  <wa-callout v-if="bulkGenerateError" variant="danger" size="s">{{ bulkGenerateError }}</wa-callout>
  <wa-callout v-if="classifyProgress" variant="brand" size="s" role="status">
    <wa-spinner slot="icon" />
    Classifying with AI… {{ classifyProgress.done }} of {{ classifyProgress.total }} cards
  </wa-callout>
  <wa-callout v-else-if="classifySummary" :variant="classifySummary.variant" size="s">{{ classifySummary.text }}</wa-callout>
</template>

<script setup lang="ts">
import { useBulkCardActions } from '../composables/useBulkCardActions'
import { useBulkClassify } from '../composables/useBulkClassify'
import { useOnline } from '../composables/useOnline'
import AppButton from './AppButton.vue'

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

// Runs in the background with its own progress line, so the selection is released right away
function classifySelection(): void {
  const ids = [...selectedIds.value]
  selectedIds.value = new Set()
  void classifySelected(ids)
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
