<template>
  <AppDialog ref="dialog" :label="label" width="s" @closed="onClosed">
    <slot />

    <template #footer>
      <AppButton data-dialog="close">Cancel</AppButton>
      <AppButton variant="danger" appearance="accent" @click="handleConfirm">{{ confirmLabel }}</AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import AppButton from './AppButton.vue'
import AppDialog from './AppDialog.vue'

defineProps<{ label: string; confirmLabel: string }>()
const emit = defineEmits<{
  confirm: []
  cancel: []
}>()

const dialog = useTemplateRef<InstanceType<typeof AppDialog>>('dialog')
let isConfirmed = false

function handleConfirm(): void {
  isConfirmed = true
  dialog.value?.close()
}

// The result is reported after the hide animation, because the parent unmounts the dialog on it.
function onClosed(): void {
  if (isConfirmed) emit('confirm')
  else emit('cancel')
}
</script>
