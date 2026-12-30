<template>
  <wa-drawer ref="drawerEl" :label="label" placement="bottom" light-dismiss @wa-after-hide="onAfterHide">
    <slot />
    <div v-if="$slots.footer" slot="footer" class="app-drawer__footer"><slot name="footer" /></div>
  </wa-drawer>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type WaDrawer from '@awesome.me/webawesome/dist/components/drawer/drawer.js'

defineProps<{ label: string }>()
const emit = defineEmits<{
  /** Fired once the hide animation has finished; the parent unmounts the drawer then. */
  closed: []
}>()

const drawerEl = ref<WaDrawer | null>(null)

// Parents mount the drawer with v-if; it opens a frame later for the same reason as AppDialog
onMounted(() => {
  requestAnimationFrame(() => {
    if (drawerEl.value) drawerEl.value.open = true
  })
})

// wa-after-hide bubbles from dropdowns inside the drawer; only the drawer's own counts
function onAfterHide(event: Event): void {
  if (event.target === event.currentTarget) emit('closed')
}
</script>

<style lang="scss" scoped>
.app-drawer__footer {
  display: flex;
  justify-content: flex-end;
  gap: var(--wa-space-s);
  width: 100%;
}
</style>
