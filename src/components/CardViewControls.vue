<template>
  <div class="card-view-controls" role="group" aria-label="View options">
    <SortSelect v-model:sort-value="sortValue" :group-by="uiStore.groupBy" @update:group-by="uiStore.setGroupBy" />
    <MultiSelectDropdown
      v-if="settings.viewMode === 'table'"
      label="Columns"
      placement="bottom-end"
      :options="COLUMN_OPTIONS"
      :model-value="settings.enabledTableColumns"
      @update:model-value="settingsStore.updateSettings({ enabledTableColumns: $event })"
    />
    <AppButton
      size="s"
      :active="settings.showTranslation"
      title="Toggle translation"
      @click="settingsStore.updateSettings({ showTranslation: !settings.showTranslation })"
    ><wa-icon name="language" label="Show translation" /></AppButton>
    <ViewToggle :model-value="settings.viewMode" @update:model-value="settingsStore.updateSettings({ viewMode: $event })" />
  </div>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useSettingsStore } from '../stores/settings'
import { useUiStore } from '../stores/ui'
import { ALL_TABLE_COLUMNS, type SortValue, type TableColumnId } from '../types'
import { TABLE_COLUMN_LABELS } from '../utils/tableColumns'
import AppButton from './AppButton.vue'
import MultiSelectDropdown, { type MultiSelectOption } from './MultiSelectDropdown.vue'
import SortSelect from './SortSelect.vue'
import ViewToggle from './ViewToggle.vue'

const COLUMN_OPTIONS: MultiSelectOption<TableColumnId>[] = ALL_TABLE_COLUMNS.map(id => ({
  value: id,
  label: TABLE_COLUMN_LABELS[id],
}))

const sortValue = defineModel<SortValue>('sortValue', { required: true })

const uiStore = useUiStore()
const settingsStore = useSettingsStore()
const { settings } = storeToRefs(settingsStore)
</script>

<style lang="scss" scoped>
.card-view-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--wa-space-s);
}
</style>
