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

      <AppSelect
        v-if="deckOptions.length > 0"
        v-model="selectedDeckId"
        label="Deck"
        :options="deckOptions"
        :disabled="isLoading"
      />

      <wa-switch
        :checked="addToReview"
        :disabled="isLoading"
        hint="Off: the card is only saved and never comes up in Review"
        @change="onAddToReviewChange"
      >Add to review</wa-switch>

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
import WaSwitch from '@awesome.me/webawesome/dist/components/switch/switch.js'
import { useCardsStore } from '../stores/cards'
import { useDecksStore } from '../stores/decks'
import { useTagsStore } from '../stores/tags'
import { useSettingsStore } from '../stores/settings'
import { createCard, generateContent as generateContentApi } from '../api/cards'
import { classifyCard } from '../lib/card-classification'
import { showSuccessToast } from '../lib/toast'
import type { Card } from '../types'
import { createNewCardSchedule } from '../../shared/fsrs'
import TagsInput from './TagsInput.vue'
import AppButton from './AppButton.vue'
import AppDialog from './AppDialog.vue'
import AppInput from './AppInput.vue'
import AppSelect, { type SelectOption } from './AppSelect.vue'
import AppTextarea from './AppTextarea.vue'

const props = defineProps<{
  modelValue: boolean
  /** Deck of the page the card is added from; empty on pages that span decks (tags, categories) */
  deckId: string
  initialTags?: string[]
}>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const cardsStore = useCardsStore()
const decksStore = useDecksStore()
const tagsStore = useTagsStore()
const settingsStore = useSettingsStore()

const dialog = useTemplateRef<InstanceType<typeof AppDialog>>('dialog')
const formId = useId()

const tagSuggestions = computed((): string[] => tagsStore.tags.map(t => t.name))

const word = ref('')
const definition = ref('')
const examples = ref('')
const tags = ref<string[]>(props.initialTags ? [...props.initialTags] : [])
const deckOptions = computed<SelectOption<string>[]>(() => decksStore.decks.map(deck => ({ value: deck.id, label: deck.name })))
// A card without a deck shows up in no deck list, so one is always preselected when there is any
const selectedDeckId = ref(props.deckId || (decksStore.decks[0]?.id ?? ''))
const addToReview = ref(true)
const isLoading = ref(false)
const error = ref('')

function onAddToReviewChange(event: Event): void {
  const control = event.currentTarget
  if (control instanceof WaSwitch) addToReview.value = control.checked
}

/** Says where the new card went, since it may not be on the page it was added from. */
function savedMessage(card: Card): string {
  const deckName = decksStore.getDeckById(card.deckId)?.name
  const place = deckName === undefined ? '' : ` to ${deckName}`
  return `“${card.word}” added${place}${card.inReview ? '' : ', not in review'}`
}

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
    deckId: selectedDeckId.value,
    tags: tags.value,
    // The server fills categories from its rules on creation
    categories: [],
    classifiedAt: null,
    createdAt: now.toISOString().slice(0, 10),
    inReview: addToReview.value,
    archived: false,
  }
  try {
    const saved = await createCard(card)
    cardsStore.addCard(saved)
    tags.value.forEach(tag => tagsStore.upsertTag(tag))
    isLoading.value = false
    dialog.value?.close()
    showSuccessToast(savedMessage(saved))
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

