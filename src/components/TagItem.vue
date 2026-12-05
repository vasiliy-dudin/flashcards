<template>
  <li class="tag-item">
    <router-link
      :to="tagPath(path)"
      class="sidebar__nav-item tag-item__link"
      :style="{ paddingLeft: `calc(var(--wa-space-m) * ${BASE_INDENT_LEVELS + depth})` }"
    >
      <wa-icon library="outline" name="tag" /><span>{{ label }}</span>
      <wa-badge class="sidebar__count tag-item__count" variant="neutral" appearance="filled" pill>{{ cardCount }}</wa-badge>
    </router-link>
    <div class="tag-item__actions">
      <wa-dropdown size="s" placement="bottom-end" @wa-select="onSelect">
        <AppButton slot="trigger" appearance="plain" size="s">
          <wa-icon name="ellipsis" label="Tag actions" />
        </AppButton>
        <wa-dropdown-item :value="TAG_ACTION.delete" variant="danger" :disabled="!isOnline">Delete tag</wa-dropdown-item>
      </wa-dropdown>
    </div>
  </li>
</template>

<script setup lang="ts">
import WaDropdownItem from '@awesome.me/webawesome/dist/components/dropdown-item/dropdown-item.js'
import { WaSelectEvent } from '@awesome.me/webawesome/dist/events/select.js'
import { useOnline } from '../composables/useOnline'
import { tagPath } from '../router/paths'
import AppButton from './AppButton.vue'

const TAG_ACTION = {
  delete: 'delete',
} as const

const BASE_INDENT_LEVELS = 1

defineProps<{
  /** Full tag name, e.g. "grammar/tense" */
  path: string
  /** Last segment of the name, shown in the row */
  label: string
  depth: number
  cardCount: number
}>()
const emit = defineEmits<{
  delete: []
}>()

const { isOnline } = useOnline()

function onSelect(event: Event): void {
  if (!(event instanceof WaSelectEvent)) return
  const item = event.detail.item
  if (!(item instanceof WaDropdownItem)) return
  if (item.value === TAG_ACTION.delete) emit('delete')
}
</script>

<style lang="scss" scoped>
// Columns: icon, name, actions, count. The link spans the whole row and shares these columns,
// so the actions sit between the name and the count without covering either.
.tag-item {
  display: grid;
  grid-template-columns: auto 1fr auto auto;
  align-items: center;
  column-gap: var(--wa-space-xs);

  // Actions show while the row is hovered or focused, and while their menu is open.
  // The wrapper carries this because wa-dropdown's own host is display: contents.
  &:hover,
  &:focus-within,
  &:has(wa-dropdown[open]) {
    .tag-item__actions {
      opacity: 1;
      pointer-events: auto;
    }
  }
}

.tag-item__link {
  grid-column: 1 / -1;
  grid-row: 1;
  display: grid;
  grid-template-columns: subgrid;
}

.tag-item__count {
  grid-column: 4;
}

.tag-item__actions {
  grid-column: 3;
  grid-row: 1;
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--wa-transition-normal) var(--wa-transition-easing);
}
</style>
