<template>
  <AppDialog ref="dialog" label="Rename deck" width="s" @closed="onClosed">
    <form :id="formId" class="wa-stack" @submit.prevent="handleSubmit">
      <AppInput v-model="name" label="Deck name" placeholder="e.g. Phrasal Verbs" required autofocus />
    </form>

    <template #footer>
      <AppButton data-dialog="close">Cancel</AppButton>
      <AppButton
        variant="brand"
        appearance="accent"
        type="submit"
        :form="formId"
        :disabled="!name.trim() || name.trim() === currentName"
      >Rename</AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { ref, useId, useTemplateRef } from 'vue'
import AppButton from './AppButton.vue'
import AppDialog from './AppDialog.vue'
import AppInput from './AppInput.vue'

const props = defineProps<{ currentName: string }>()
const emit = defineEmits<{
  confirm: [newName: string]
  cancel: []
}>()

const dialog = useTemplateRef<InstanceType<typeof AppDialog>>('dialog')
const formId = useId()
const name = ref(props.currentName)
let confirmedName: string | null = null

function handleSubmit(): void {
  const trimmed = name.value.trim()
  if (!trimmed || trimmed === props.currentName) return
  confirmedName = trimmed
  dialog.value?.close()
}

// The result is reported after the hide animation, because the parent unmounts the dialog on it.
function onClosed(): void {
  if (confirmedName === null) emit('cancel')
  else emit('confirm', confirmedName)
}
</script>
