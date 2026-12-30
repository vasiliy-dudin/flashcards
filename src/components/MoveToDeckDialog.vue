<template>
  <AppDialog ref="dialog" :label="label" width="s" @closed="onClosed">
    <form :id="formId" @submit.prevent="handleSubmit">
      <AppSelect v-model="selectedDeckId" label="Deck" placeholder="Choose a deck" :options="deckOptions" />
    </form>

    <template #footer>
      <AppButton data-dialog="close">Cancel</AppButton>
      <AppButton
        variant="brand"
        appearance="accent"
        type="submit"
        :form="formId"
        :disabled="selectedDeckId === ''"
      >Move</AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vue'
import { useDecksStore } from '../stores/decks'
import AppButton from './AppButton.vue'
import AppDialog from './AppDialog.vue'
import AppSelect, { type SelectOption } from './AppSelect.vue'

defineProps<{ label: string }>()
const emit = defineEmits<{
  move: [deckId: string]
  cancel: []
}>()

const decksStore = useDecksStore()
const dialog = useTemplateRef<InstanceType<typeof AppDialog>>('dialog')
const formId = useId()

const deckOptions = computed<SelectOption<string>[]>(() => decksStore.decks.map(deck => ({ value: deck.id, label: deck.name })))
const selectedDeckId = ref('')
let isSubmitted = false

function handleSubmit(): void {
  if (selectedDeckId.value === '') return
  isSubmitted = true
  dialog.value?.close()
}

// The result is reported after the hide animation, because the parent unmounts the dialog on it.
function onClosed(): void {
  if (isSubmitted) emit('move', selectedDeckId.value)
  else emit('cancel')
}
</script>
