<template>
  <AppDialog ref="dialog" label="Edit card" :locked="isSaving" @closed="onClosed">
    <form :id="formId" class="wa-stack" @submit.prevent="handleSubmit">
      <AppInput v-model="word" label="Word or phrase" :disabled="isSaving" required autofocus />

      <AppInput v-model="definition" label="Translation / Definition" :disabled="isSaving" required />

      <AppTextarea
        v-model="examples"
        label="Examples"
        hint="Optional, one per line"
        :rows="3"
        :disabled="isSaving"
      />

      <TagsInput
        v-model="tags"
        label="Tags"
        hint="Enter or comma to confirm each tag"
        :suggestions="tagSuggestions"
        :disabled="isSaving"
      />

      <AppSelect
        v-if="deckOptions.length > 0"
        v-model="selectedDeckId"
        label="Deck"
        placeholder="No deck"
        :options="deckOptions"
        :disabled="isSaving"
      />

      <CategoryCheckboxes v-model="categories" :disabled="isSaving" />

      <wa-callout v-if="error" variant="danger" size="s">{{ error }}</wa-callout>
    </form>

    <template #footer>
      <AppButton data-dialog="close" :disabled="isSaving">Cancel</AppButton>
      <AppButton
        variant="brand"
        appearance="accent"
        type="submit"
        :form="formId"
        :disabled="isSaving || !word.trim() || !definition.trim()"
      >{{ isSaving ? 'Saving…' : 'Save' }}</AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { ref, computed, useId, useTemplateRef } from 'vue'
import { useCardsStore } from '../stores/cards'
import { useDecksStore } from '../stores/decks'
import { useTagsStore } from '../stores/tags'
import { updateCard as updateCardApi } from '../api/cards'
import type { Card } from '../types'
import { normalizeCategories, type WordCategory } from '../../shared/categories'
import CategoryCheckboxes from './CategoryCheckboxes.vue'
import TagsInput from './TagsInput.vue'
import AppButton from './AppButton.vue'
import AppDialog from './AppDialog.vue'
import AppInput from './AppInput.vue'
import AppSelect, { type SelectOption } from './AppSelect.vue'
import AppTextarea from './AppTextarea.vue'

const props = defineProps<{ card: Card }>()
const emit = defineEmits<{
  saved: [card: Card]
  close: []
}>()

const cardsStore = useCardsStore()
const decksStore = useDecksStore()
const tagsStore = useTagsStore()

const dialog = useTemplateRef<InstanceType<typeof AppDialog>>('dialog')
const formId = useId()
let savedCard: Card | null = null

const tagSuggestions = computed((): string[] => tagsStore.tags.map(t => t.name))

const word = ref(props.card.word)
const definition = ref(props.card.definition)
const examples = ref(props.card.examples.join('\n'))
const tags = ref<string[]>([...props.card.tags])
const deckOptions = computed<SelectOption<string>[]>(() => decksStore.decks.map(deck => ({ value: deck.id, label: deck.name })))
// Empty for a card without a deck: it stays so until the user picks one
const selectedDeckId = ref(props.card.deckId)
// Normalized up front, so a card without categories (cached by an older version) starts at General
const initialCategories = normalizeCategories(props.card.categories)
const categories = ref<WordCategory[]>(initialCategories)
const isSaving = ref(false)
const error = ref('')

// The result is reported after the hide animation, because the parent unmounts the dialog on it.
function onClosed(): void {
  if (savedCard === null) emit('close')
  else emit('saved', savedCard)
}

function haveCategoriesChanged(): boolean {
  return categories.value.join() !== initialCategories.join()
}

async function handleSubmit(): Promise<void> {
  const trimmedWord = word.value.trim()
  const trimmedDefinition = definition.value.trim()
  if (!trimmedWord || !trimmedDefinition) return
  isSaving.value = true
  error.value = ''
  try {
    const updated = await updateCardApi(props.card.id, {
      word: trimmedWord,
      definition: trimmedDefinition,
      examples: examples.value.split('\n').map(s => s.trim()).filter(Boolean),
      tags: tags.value,
      deckId: selectedDeckId.value,
      // Sent only when changed: the server takes sent categories as a manual choice and keeps AI off them
      ...(haveCategoriesChanged() ? { categories: categories.value } : {}),
    })
    cardsStore.updateCard(props.card.id, updated)
    if (haveCategoriesChanged()) cardsStore.clearClassificationError(props.card.id)
    const added = tags.value.filter(t => !props.card.tags.includes(t))
    const removed = props.card.tags.filter(t => !tags.value.includes(t))
    added.forEach(t => tagsStore.upsertTag(t))
    removed.forEach(t => tagsStore.decrementTag(t))
    savedCard = updated
    dialog.value?.close()
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Something went wrong.'
    console.error('[CardEditModal] Card update failed:', props.card.id, err)
  } finally {
    isSaving.value = false
  }
}
</script>

