<template>
  <AppDialog ref="dialog" label="New deck" width="s" :locked="isLoading" @closed="emit('update:modelValue', false)">
    <form :id="formId" class="wa-stack" @submit.prevent="handleSubmit">
      <AppInput
        v-model="name"
        label="Deck name"
        placeholder="e.g. Phrasal Verbs"
        :disabled="isLoading"
        required
        autofocus
      />
      <wa-callout v-if="error" variant="danger" size="s">{{ error }}</wa-callout>
    </form>

    <template #footer>
      <AppButton data-dialog="close" :disabled="isLoading">Cancel</AppButton>
      <AppButton
        variant="brand"
        appearance="accent"
        type="submit"
        :form="formId"
        :disabled="isLoading || !name.trim()"
      >{{ isLoading ? 'Creating…' : 'Create deck' }}</AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { ref, useId, useTemplateRef } from 'vue'
import { useDecksStore } from '../stores/decks'
import { createDeck } from '../api/decks'
import AppButton from './AppButton.vue'
import AppDialog from './AppDialog.vue'
import AppInput from './AppInput.vue'

const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const decksStore = useDecksStore()
const dialog = useTemplateRef<InstanceType<typeof AppDialog>>('dialog')
const formId = useId()

const name = ref('')
const isLoading = ref(false)
const error = ref('')

async function handleSubmit(): Promise<void> {
  const trimmedName = name.value.trim()
  if (!trimmedName) return
  isLoading.value = true
  error.value = ''
  try {
    const deck = await createDeck(trimmedName)
    decksStore.addDeck(deck)
    dialog.value?.close()
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Something went wrong.'
    console.error('[CreateDeckModal] Deck creation failed:', trimmedName, err)
  } finally {
    isLoading.value = false
  }
}
</script>

