<template>
  <wa-dialog
    ref="dialogEl"
    class="app-dialog"
    :class="`app-dialog--${width}`"
    :label="label"
    light-dismiss
    @click.stop
    @wa-hide="onHide"
    @wa-after-hide="onAfterHide"
  >
    <div v-if="$slots['header-actions']" slot="header-actions"><slot name="header-actions" /></div>
    <slot />
    <div v-if="$slots.footer" slot="footer" class="app-dialog__footer">
      <slot name="footer" />
    </div>
  </wa-dialog>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type WaDialog from '@awesome.me/webawesome/dist/components/dialog/dialog.js'

const { width = 'm', locked = false } = defineProps<{
  label: string
  width?: 's' | 'm'
  /** Ignores Escape, backdrop and close-button requests, e.g. while a save is in flight. */
  locked?: boolean
}>()
const emit = defineEmits<{
  /** Fired once the hide animation has finished; the parent unmounts the dialog then. */
  closed: []
}>()

const dialogEl = ref<WaDialog | null>(null)
// A close requested by the app itself (e.g. after a successful save) is never blocked by `locked`,
// which may still hold its old value until Vue re-renders.
let isClosingFromCode = false

// Parents mount the dialog with v-if, so it opens on mount. It opens a frame later, once wa-dialog has
// rendered: one that is open before its first render skips the show animation and autofocus.
onMounted(() => {
  requestAnimationFrame(() => {
    if (dialogEl.value) dialogEl.value.open = true
  })
})

/** Starts the hide animation; `closed` follows when it ends. */
function close(): void {
  if (!dialogEl.value) return
  isClosingFromCode = true
  dialogEl.value.open = false
}

defineExpose({ close })

// Clicks stop at the host (@click.stop): the dialog stays where its parent mounted it, often inside
// a clickable card. wa-dropdown closes on pointerdown, so menus inside the dialog still work.

// wa-hide and wa-after-hide bubble from nested dropdowns and dialogs; only this dialog's own count.
function isOwnEvent(event: Event): boolean {
  return event.target === event.currentTarget
}

function onHide(event: Event): void {
  if (isOwnEvent(event) && locked && !isClosingFromCode) event.preventDefault()
}

function onAfterHide(event: Event): void {
  if (!isOwnEvent(event)) return
  isClosingFromCode = false
  emit('closed')
}
</script>

<style lang="scss" scoped>
.app-dialog--s {
  // Fits a single short field such as a deck name.
  --width: 25rem;
}

.app-dialog--m {
  // Fits the card forms and the card details without wrapping the toolbar.
  --width: 34rem;
}

.app-dialog__footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--wa-space-s);
  width: 100%;
}
</style>
