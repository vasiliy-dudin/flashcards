<template>
  <AppDialog ref="dialog" class="card-detail" :label="card.word" @closed="emit('update:modelValue', false)">
    <!-- Playback sits next to the close button, where it is always in reach -->
    <template v-if="card.audioUrl" #header-actions>
      <AppButton appearance="plain" @click="playAudio">
        <wa-icon library="outline" name="play" label="Play pronunciation" />
      </AppButton>
    </template>

    <div class="card-detail__body">

      <!-- The answer: the most prominent text after the word, so it needs no label -->
      <p class="card-detail__translation">{{ card.definition }}</p>
      <!-- Separates the answer from the reference material below it -->
      <wa-divider v-if="hasContentBelowTranslation" class="card-detail__divider" />

      <section v-if="card.examples.length > 0" class="card-detail__section">
        <h3 class="section-label card-detail__section-title">Examples</h3>
        <ul class="card-detail__list">
          <li v-for="example in card.examples" :key="example">{{ example }}</li>
        </ul>
      </section>

      <section v-if="card.dictionary.meanings.length > 0" class="card-detail__section">
        <h3 class="section-label card-detail__section-title">Dictionary</h3>
        <ol class="card-detail__meanings">
          <li v-for="meaning in card.dictionary.meanings" :key="meaning">{{ formatMeaning(meaning) }}</li>
        </ol>
      </section>

      <section v-if="card.dictionary.transcription" class="card-detail__section">
        <h3 class="section-label card-detail__section-title">Transcription</h3>
        <p class="card-detail__transcription">{{ card.dictionary.transcription }}</p>
      </section>

      <section v-if="card.aiExample" class="card-detail__section">
        <div class="card-detail__section-header">
          <h3 class="section-label card-detail__section-title">AI Example</h3>
          <AppButton
            appearance="plain"
            size="s"
            :disabled="isRegeneratingExample"
            @click="handleRegenerateExample"
          >
            <wa-icon name="rotate-right" label="Regenerate AI example" />
          </AppButton>
        </div>
        <p class="card-detail__ai-example">
          <template v-for="(part, index) in aiExampleParts" :key="index">
            <strong v-if="part.bold">{{ part.text }}</strong>
            <template v-else>{{ part.text }}</template>
          </template>
        </p>
        <wa-callout v-if="regenerateExampleError" variant="danger" size="s">{{ regenerateExampleError }}</wa-callout>
      </section>

      <wa-callout v-else-if="regenerateExampleError" variant="danger" size="s">{{ regenerateExampleError }}</wa-callout>

      <!-- Metadata stays last -->
      <section v-if="hasCategorySection" class="card-detail__section">
        <h3 class="section-label card-detail__section-title">Categories</h3>
        <div v-if="card.categories.length > 0" class="card-detail__tags">
          <CategoryBadges :categories="card.categories" />
        </div>
        <p v-if="classificationNote" class="card-detail__note">{{ classificationNote }}</p>
        <wa-callout v-if="classificationError" variant="warning" size="s">{{ classificationError }}</wa-callout>
      </section>

      <section v-if="card.tags.length > 0" class="card-detail__section">
        <h3 class="section-label card-detail__section-title">Tags</h3>
        <div class="card-detail__tags">
          <wa-tag v-for="tag in card.tags" :key="tag" size="s" pill>{{ tag }}</wa-tag>
        </div>
      </section>
    </div>

    <template #footer>
      <div class="card-detail__meta">
        <span>Due: {{ formatDate(card.dueDate) }}</span>
        <span>Interval: {{ card.interval }}d</span>
      </div>
      <div class="card-detail__footer-actions">
        <!-- A secondary action: plain so it stays quieter than Edit, same size so the row lines up -->
        <AppButton
          v-if="!card.aiExample"
          appearance="plain"
          size="s"
          :disabled="isRegeneratingExample"
          @click="handleRegenerateExample"
        >{{ isRegeneratingExample ? 'Generating…' : 'Generate AI data' }}</AppButton>
        <AppButton size="s" @click="showEditModal = true">Edit</AppButton>
        <CardActionMenu
          :card="card"
          :show-edit="false"
          @deleted="dialog?.close()"
        />
      </div>
    </template>

    <CardEditModal
      v-if="showEditModal"
      :card="card"
      @saved="showEditModal = false"
      @close="showEditModal = false"
    />
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import type { Card } from '../types'
import { formatDate } from '../utils/formatDate'
import { splitHighlight } from '../utils/highlightWord'
import { formatMeaning } from '../utils/formatMeaning'
import { regenerateExample, generateContent } from '../api/cards'
import { useCardsStore } from '../stores/cards'
import { useSettingsStore } from '../stores/settings'
import CardEditModal from './CardEditModal.vue'
import CardActionMenu from './CardActionMenu.vue'
import CategoryBadges from './CategoryBadges.vue'
import AppButton from './AppButton.vue'
import AppDialog from './AppDialog.vue'

const props = defineProps<{ modelValue: boolean; card: Card }>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const cardsStore = useCardsStore()
const settingsStore = useSettingsStore()
const dialog = useTemplateRef<InstanceType<typeof AppDialog>>('dialog')
const showEditModal = ref(false)
const isRegeneratingExample = ref(false)
const regenerateExampleError = ref('')

const classificationError = computed<string | undefined>(() => cardsStore.classificationErrors.get(props.card.id))

/** Says that AI is working on the categories, or has not yet, so rule-only categories are not taken as final. */
const classificationNote = computed<string>(() => {
  if (cardsStore.pendingClassificationIds.has(props.card.id)) return 'Classifying with AI…'
  if (props.card.classifiedAt === null && !classificationError.value) return 'Set by rules only; AI has not classified this card yet.'
  return ''
})

const hasCategorySection = computed<boolean>(() =>
  props.card.categories.length > 0 || classificationNote.value !== '' || classificationError.value !== undefined,
)

const aiExampleParts = computed(() => splitHighlight(props.card.aiExample, props.card.word))

/** True when anything is shown under the translation; otherwise the divider would separate nothing. */
const hasContentBelowTranslation = computed<boolean>(() =>
  props.card.examples.length > 0 ||
  props.card.dictionary.meanings.length > 0 ||
  props.card.dictionary.transcription !== '' ||
  props.card.aiExample !== '' ||
  props.card.tags.length > 0 ||
  hasCategorySection.value ||
  regenerateExampleError.value !== ''
)

async function handleRegenerateExample(): Promise<void> {
  if (isRegeneratingExample.value) return
  isRegeneratingExample.value = true
  regenerateExampleError.value = ''
  cardsStore.startGenerating(props.card.id)
  const customPrompt = settingsStore.settings.aiPrompt.trim() || undefined
  try {
    const updated = props.card.aiExample
      ? await regenerateExample(props.card.id, customPrompt)
      : await generateContent(props.card.id, customPrompt)
    cardsStore.updateCard(updated.id, { dictionary: updated.dictionary, aiExample: updated.aiExample })
  } catch (err) {
    regenerateExampleError.value = err instanceof Error ? err.message : 'Failed to regenerate example.'
    console.error('[CardDetailModal] regenerateExample failed:', props.card.id, err)
  } finally {
    cardsStore.stopGenerating(props.card.id)
    isRegeneratingExample.value = false
  }
}

function playAudio(): void {
  if (!props.card.audioUrl) return
  new Audio(props.card.audioUrl).play().catch(err => {
    console.error('[CardDetailModal] Audio playback failed:', props.card.word, err)
  })
}

</script>

<style lang="scss" scoped>
// The card itself is the content here, so its text is set a step larger than the app's dense lists.
.card-detail::part(title) {
  font-size: var(--wa-font-size-xl);
}

// Sections sit well apart while a label hugs its content (xs below), so each label clearly
// belongs to what follows it.
// Actions and scheduling meta are a different kind of thing from the card content above them
.card-detail::part(footer) {
  border-top: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  // wa-dialog pads its footer only below; the line needs the same room above the buttons
  padding-top: var(--spacing);
}

.card-detail__body {
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-xl);
}

.card-detail__transcription {
  font-size: var(--wa-font-size-m);
  overflow-wrap: anywhere;
}

// The body's gap already spaces it evenly on both sides
.card-detail__divider {
  --spacing: 0;
}

.card-detail__translation {
  font-size: var(--wa-font-size-l);
  line-height: var(--wa-line-height-condensed);
}

.card-detail__section-title {
  font-size: var(--wa-font-size-xs);
  margin-bottom: var(--wa-space-xs);
}

// Exactly one label line tall: the regenerate button is centered on it and overflows evenly,
// so this label gets the same spacing as the labels without a button.
.card-detail__section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--wa-space-xs);
  height: 1lh;
  margin-bottom: var(--wa-space-xs);
  font-size: var(--wa-font-size-xs);
  line-height: var(--wa-line-height-condensed);

  .card-detail__section-title {
    margin-bottom: 0;
  }
}

.card-detail__meanings,
.card-detail__list {
  margin: 0;
  padding-left: var(--wa-space-m);
  font-size: var(--wa-font-size-m);
  line-height: var(--wa-line-height-normal);

  li + li { margin-top: var(--wa-space-2xs); }
}

.card-detail__ai-example {
  font-size: var(--wa-font-size-m);
  font-style: italic;
  color: var(--wa-color-text-quiet);
  line-height: var(--wa-line-height-normal);
}

.card-detail__tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--wa-space-2xs);
}

.card-detail__note {
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-quiet);
}

.card-detail__meta {
  display: flex;
  gap: var(--wa-space-s);
  font-size: var(--wa-font-size-xs);
  color: var(--wa-color-text-quiet);
}

.card-detail__footer-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: var(--wa-space-xs);
}
</style>
