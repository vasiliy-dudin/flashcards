<template>
  <li class="deck-item">
    <router-link :to="`/deck/${deck.id}`" class="deck-item__link">
      <wa-icon library="outline" name="layers" /><span>{{ deck.name }}</span>
      <wa-badge class="deck-item__count" variant="neutral" appearance="filled" pill>{{ cardCount }}</wa-badge>
    </router-link>
    <div class="deck-item__actions">
      <wa-dropdown size="s" placement="bottom-end" @wa-select="onSelect">
        <AppButton slot="trigger" appearance="plain" size="s">
          <wa-icon name="ellipsis" label="Deck actions" />
        </AppButton>
        <wa-dropdown-item :value="DECK_ACTION.rename">Rename</wa-dropdown-item>
        <wa-dropdown-item :value="DECK_ACTION.delete" variant="danger">Delete</wa-dropdown-item>
      </wa-dropdown>
    </div>
  </li>
</template>

<script setup lang="ts">
import WaDropdownItem from '@awesome.me/webawesome/dist/components/dropdown-item/dropdown-item.js'
import { WaSelectEvent } from '@awesome.me/webawesome/dist/events/select.js'
import type { Deck } from '../types'
import AppButton from './AppButton.vue'

const DECK_ACTION = {
  rename: 'rename',
  delete: 'delete',
} as const

defineProps<{ deck: Deck; cardCount: number }>()
const emit = defineEmits<{
  rename: []
  delete: []
}>()

function onSelect(event: Event): void {
  if (!(event instanceof WaSelectEvent)) return
  const item = event.detail.item
  if (!(item instanceof WaDropdownItem)) return
  if (item.value === DECK_ACTION.rename) emit('rename')
  if (item.value === DECK_ACTION.delete) emit('delete')
}
</script>

<style lang="scss" scoped>
// Columns: icon, name, actions, count. The link spans the whole row and shares these columns,
// so the actions sit between the name and the count without covering either.
.deck-item {
  display: grid;
  grid-template-columns: auto 1fr auto auto;
  align-items: center;
  column-gap: var(--wa-space-xs);

  // Actions show while the row is hovered or focused, and while their menu is open.
  // The wrapper carries this because wa-dropdown's own host is display: contents.
  &:hover,
  &:focus-within,
  &:has(wa-dropdown[open]) {
    .deck-item__actions {
      opacity: 1;
      pointer-events: auto;
    }
  }
}

.deck-item__link {
  grid-column: 1 / -1;
  grid-row: 1;
  display: grid;
  grid-template-columns: subgrid;
  align-items: center;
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

.deck-item__count {
  grid-column: 4;
}

.deck-item__actions {
  grid-column: 3;
  grid-row: 1;
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--wa-transition-normal) var(--wa-transition-easing);
}
</style>
