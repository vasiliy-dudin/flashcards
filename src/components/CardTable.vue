<template>
  <template v-if="cards.length === 0">
    <p class="card-table__empty">No cards here yet.</p>
  </template>
  <template v-else>
    <div v-if="showColumnPicker" class="card-table__toolbar">
      <MultiSelectDropdown
        label="Columns"
        placement="bottom-end"
        :options="COLUMN_OPTIONS"
        :model-value="settingsStore.settings.enabledTableColumns"
        @update:model-value="settingsStore.updateSettings({ enabledTableColumns: $event })"
      />
    </div>
    <div class="card-table-wrap">
      <table class="card-table">
        <thead>
          <tr>
            <th class="card-table__th card-table__th--checkbox"></th>
            <template v-for="colDef in enabledColumnDefs" :key="colDef.id">
              <th v-if="colDef.id === 'transcription'" class="card-table__th card-table__th--audio"></th>
              <th class="card-table__th">{{ colDef.label }}</th>
            </template>
            <th class="card-table__th card-table__th--actions"></th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="card in props.cards"
            :key="card.id"
            class="card-table__row"
            :class="{ 'is-selected': selectedIds.has(card.id) }"
            @mousedown.shift.prevent
            @click="onRowClick(card, $event)"
          >
            <td class="card-table__td card-table__td--checkbox" @click.stop>
              <wa-checkbox
                class="wa-visually-hidden-label"
                :checked="selectedIds.has(card.id)"
                @change="onCheckboxChange(card)"
              >Select {{ card.word }}</wa-checkbox>
            </td>
            <template v-for="colDef in enabledColumnDefs" :key="colDef.id">
              <td v-if="colDef.id === 'transcription'" class="card-table__td card-table__td--audio">
                <span v-if="cardsStore.aiActivityLabel(card.id)" class="card-table__spinner" role="status">
                  <wa-spinner />
                  <span class="wa-visually-hidden">{{ cardsStore.aiActivityLabel(card.id) }}</span>
                </span>
                <AppButton
                  v-else
                  appearance="plain"
                  size="s"
                  :disabled="!card.audioUrl"
                  @click.stop="playAudio(card)"
                ><wa-icon library="outline" name="play" label="Play pronunciation" /></AppButton>
              </td>
              <td
                class="card-table__td"
                :class="{ 'card-table__td--word': colDef.id === 'word' }"
              >
                <template v-if="colDef.id === 'dueDate'">
                  <span v-if="isCardInReview(card)" class="card-table__due" :class="dueBadgeClass(card.dueDate)">
                    {{ formatDate(card.dueDate) }}
                  </span>
                  <span v-else class="card-table__due is-inactive">{{ NOT_IN_REVIEW_LABEL }}</span>
                </template>
                <template v-else-if="colDef.id === 'tags'">
                  {{ card.tags.join(', ') }}
                </template>
                <template v-else>
                  {{ getCellText(card, colDef.id) }}
                  <ClassificationWarning v-if="colDef.id === 'word'" :card-id="card.id" />
                </template>
              </td>
            </template>
            <td class="card-table__td card-table__td--actions" @click.stop>
              <CardActionMenu :card="card" appearance="plain" @edit="editingCard = card" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </template>

  <CardEditModal
    v-if="editingCard"
    :card="editingCard"
    @saved="editingCard = null"
    @close="editingCard = null"
  />
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Card, TableColumnId } from '../types'
import { ALL_TABLE_COLUMNS } from '../types'
import { formatDate } from '../utils/formatDate'
import { getCardDueStatus, isCardInReview, NOT_IN_REVIEW_LABEL } from '../utils/cardStatus'
import { useSettingsStore } from '../stores/settings'
import { useCardsStore } from '../stores/cards'
import AppButton from './AppButton.vue'
import CardActionMenu from './CardActionMenu.vue'
import ClassificationWarning from './ClassificationWarning.vue'
import MultiSelectDropdown from './MultiSelectDropdown.vue'
import type { MultiSelectOption } from './MultiSelectDropdown.vue'
import CardEditModal from './CardEditModal.vue'

interface ColumnDef {
  id: TableColumnId
  label: string
}

const COLUMN_DEFS: Record<TableColumnId, ColumnDef> = {
  word:          { id: 'word',          label: 'Word' },
  translation:   { id: 'translation',   label: 'Translation' },
  transcription: { id: 'transcription', label: 'Transcription' },
  tags:          { id: 'tags',          label: 'Tags' },
  categories:    { id: 'categories',    label: 'Categories' },
  interval:      { id: 'interval',      label: 'Interval' },
  dueDate:       { id: 'dueDate',       label: 'Due date' },
  createdAt:     { id: 'createdAt',     label: 'Created' },
}

const props = withDefaults(
  defineProps<{
    cards: Card[]
    selectedIds?: Set<string>
    /** Off for every table after the first when a list is split into sections */
    showColumnPicker?: boolean
  }>(),
  { selectedIds: () => new Set<string>(), showColumnPicker: true }
)
const emit = defineEmits<{
  open: [card: Card]
  'update:selectedIds': [ids: Set<string>]
}>()

const settingsStore = useSettingsStore()
const cardsStore = useCardsStore()
const editingCard = ref<Card | null>(null)

const COLUMN_OPTIONS: MultiSelectOption<TableColumnId>[] = ALL_TABLE_COLUMNS.map(id => ({
  value: id,
  label: COLUMN_DEFS[id].label,
}))

const enabledColumnDefs = computed<ColumnDef[]>(() =>
  ALL_TABLE_COLUMNS
    .filter(id => settingsStore.settings.enabledTableColumns.includes(id))
    .map(id => COLUMN_DEFS[id])
)

const lastSelectedId = ref<string | null>(null)

function toggleSelection(set: Set<string>, id: string): Set<string> {
  const next = new Set(set)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  return next
}

function rangeSelect(anchorId: string, targetId: string): Set<string> {
  const ids = props.cards.map(c => c.id)
  const from = ids.indexOf(anchorId)
  const to = ids.indexOf(targetId)
  if (from === -1 || to === -1) return new Set(props.selectedIds)
  const [lo, hi] = from < to ? [from, to] : [to, from]
  const next = new Set(props.selectedIds)
  ids.slice(lo, hi + 1).forEach((id: string) => next.add(id))
  return next
}

function onCheckboxChange(card: Card): void {
  lastSelectedId.value = card.id
  emit('update:selectedIds', toggleSelection(props.selectedIds, card.id))
}

function onRowClick(card: Card, event: MouseEvent): void {
  if (event.ctrlKey || event.metaKey) {
    lastSelectedId.value = card.id
    emit('update:selectedIds', toggleSelection(props.selectedIds, card.id))
    return
  }
  if (event.shiftKey && lastSelectedId.value) {
    emit('update:selectedIds', rangeSelect(lastSelectedId.value, card.id))
    return
  }
  emit('open', card)
}

function getCellText(card: Card, id: TableColumnId): string {
  switch (id) {
    case 'word':          return card.word
    case 'translation':   return card.definition
    case 'transcription': return card.dictionary.transcription
    case 'tags':          return card.tags.join(', ')
    case 'categories':    return card.categories.join(', ')
    case 'interval':      return `${card.interval}d`
    case 'dueDate':       return formatDate(card.dueDate)
    case 'createdAt':     return formatDate(card.createdAt)
  }
}

function dueBadgeClass(dueDate: string): string {
  return `is-${getCardDueStatus(dueDate)}`
}

function playAudio(card: Card): void {
  if (!card.audioUrl) return
  new Audio(card.audioUrl).play().catch(err => {
    console.error('[CardTable] Audio playback failed:', card.word, err)
  })
}
</script>

<style lang="scss" scoped>
// Same surface as the grid cards, so hover and selection tints stand out from the page background.
.card-table-wrap {
  overflow-x: auto;
  background-color: var(--wa-color-surface-default);
  border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  border-radius: var(--wa-border-radius-m);
}

.card-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--wa-font-size-s);
}

.card-table__th {
  padding: var(--wa-space-xs) var(--wa-space-m);
  text-align: left;
  font-weight: var(--wa-font-weight-semibold);
  color: var(--wa-color-text-quiet);
  border-bottom: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  white-space: nowrap;
}

.card-table__row {
  transition: background-color var(--wa-transition-normal) var(--wa-transition-easing);
  cursor: pointer;

  &:not(:last-child) {
    border-bottom: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  }

  // A step darker than the quiet fill so the eye can follow a row across the wide table
  &:hover {
    background-color: var(--wa-color-neutral-fill-normal);
  }
}

.card-table__td {
  padding: var(--wa-space-s) var(--wa-space-m);
  vertical-align: middle;
  color: var(--wa-color-text-quiet);
}

.card-table__td--word {
  font-weight: var(--wa-font-weight-semibold);
  color: var(--wa-color-text-normal);
}

.card-table__due {
  &.is-overdue {
    color: var(--wa-color-danger-on-quiet);
  }

  &.is-due {
    color: var(--wa-color-warning-on-quiet);
  }

  &.is-future {
    color: var(--wa-color-text-quiet);
  }

  &.is-inactive {
    color: var(--wa-color-text-quiet);
    font-style: italic;
  }
}

.card-table__th--checkbox,
.card-table__td--checkbox {
  width: var(--wa-space-2xl);
  padding: 0 var(--wa-space-xs);
  text-align: center;
}

.card-table__row.is-selected,
.card-table__row.is-selected:hover {
  background-color: var(--wa-color-brand-fill-quiet);
}

.card-table__th--audio,
.card-table__td--audio {
  width: var(--wa-space-2xl);
  padding: 0 var(--wa-space-xs);
  text-align: center;
}

.card-table__spinner {
  vertical-align: middle;
}

.card-table__th--actions,
.card-table__td--actions {
  width: var(--wa-space-2xl);
  padding: 0 var(--wa-space-xs);
  text-align: center;
}

.card-table__empty {
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-quiet);
  font-style: italic;
}

.card-table__toolbar {
  display: flex;
  justify-content: flex-end;
  padding-bottom: var(--wa-space-s);
}
</style>
