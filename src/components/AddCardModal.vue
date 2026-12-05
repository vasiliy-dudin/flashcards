<template>
  <AppDialog ref="dialog" label="Add card" :locked="isLoading" @closed="emit('update:modelValue', false)">
    <form :id="formId" class="wa-stack" @submit.prevent="handleSubmit">
      <AppInput
        v-model="word"
        label="Word or phrase"
        placeholder="e.g. ephemeral"
        :disabled="isLoading"
        required
        autofocus
      />

      <AppInput
        v-model="definition"
        label="Translation / Definition"
        placeholder="e.g. lasting a very short time"
        :disabled="isLoading"
        required
      />

      <AppTextarea
        v-model="examples"
        label="Examples"
        hint="Optional, one per line"
        placeholder="She kept meticulous records.&#10;It was an ephemeral moment."
        :rows="3"
        :disabled="isLoading"
      />

      <TagsInput
        v-model="tags"
        label="Tags"
        hint="Enter or comma to confirm each tag"
        :suggestions="tagSuggestions"
        :disabled="isLoading"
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
        :disabled="isLoading || !word.trim() || !definition.trim()"
      >{{ isLoading ? 'Saving…' : 'Add card' }}</AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { ref, computed, useId, useTemplateRef } from 'vue'
import { useCardsStore } from '../stores/cards'
import { useTagsStore } from '../stores/tags'
import { useSettingsStore } from '../stores/settings'
import { createCard, generateContent as generateContentApi } from '../api/cards'
import { classifyCard } from '../lib/card-classification'
import type { Card } from '../types'
import { createNewCardSchedule } from '../../shared/fsrs'
import TagsInput from './TagsInput.vue'
import AppButton from './AppButton.vue'
import AppDialog from './AppDialog.vue'
import AppInput from './AppInput.vue'
import AppTextarea from './AppTextarea.vue'

const props = defineProps<{ modelValue: boolean; deckId: string; initialTags?: string[] }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const cardsStore = useCardsStore()
const tagsStore = useTagsStore()
const settingsStore = useSettingsStore()

const dialog = useTemplateRef<InstanceType<typeof AppDialog>>('dialog')
const formId = useId()

const tagSuggestions = computed((): string[] => tagsStore.tags.map(t => t.name))

const word = ref('')
const definition = ref('')
const examples = ref('')
const tags = ref<string[]>(props.initialTags ? [...props.initialTags] : [])
const isLoading = ref(false)
const error = ref('')

async function handleSubmit(): Promise<void> {
  const trimmedWord = word.value.trim()
  const trimmedDefinition = definition.value.trim()
  if (!trimmedWord || !trimmedDefinition) return
  isLoading.value = true
  error.value = ''
  const now = new Date()
  const card: Card = {
    ...createNewCardSchedule(now),
    id: crypto.randomUUID(),
    word: trimmedWord,
    definition: trimmedDefinition,
    examples: examples.value.split('\n').map(s => s.trim()).filter(Boolean),
    dictionary: { transcription: '', meanings: [] },
    aiExample: '',
    audioUrl: null,
    deckId: props.deckId,
    tags: tags.value,
    // The server fills categories from its rules on creation
    categories: [],
    classifiedAt: null,
    createdAt: now.toISOString().slice(0, 10),
    inReview: false,
    archived: false,
  }
  try {
    const saved = await createCard(card)
    cardsStore.addCard(saved)
    tags.value.forEach(tag => tagsStore.upsertTag(tag))
    isLoading.value = false
    dialog.value?.close()
    void generateContentInBackground(saved.id)
    // Rules already set the obvious categories; AI adds the rest and topic tags in the background
    void classifyCard(saved.id, false)
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Something went wrong.'
    console.error('[AddCardModal] Card creation failed:', trimmedWord, err)
  } finally {
    isLoading.value = false
  }
}

// The server persists AI content itself and generates audio on card creation,
// so the client only refreshes its cache and never writes these fields back.
async function generateContentInBackground(id: string): Promise<void> {
  cardsStore.startGenerating(id)
  const customPrompt = settingsStore.settings.aiPrompt.trim() || undefined
  try {
    const updated = await generateContentApi(id, customPrompt)
    cardsStore.updateCard(id, {
      dictionary: updated.dictionary,
      aiExample: updated.aiExample,
      audioUrl: updated.audioUrl,
    })
  } catch (err) {
    console.error('[AddCardModal] Background generation failed:', id, err)
  } finally {
    cardsStore.stopGenerating(id)
  }
}
</script>

