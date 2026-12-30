<template>
  <div class="review-card">
    <div class="review-card__front">
      <span v-if="!isReverse" class="review-card__word">{{ card.word }}</span>
      <p v-else class="review-card__definition">{{ card.definition }}</p>
    </div>
    <!-- Inert until revealed: collapsed text is still read out by screen readers -->
    <div class="review-card__reveal" :class="{ 'is-revealed': isRevealed }" :inert="!isRevealed">
      <div class="review-card__answer">
        <div class="review-card__section">
          <span v-if="isReverse" class="review-card__word">{{ card.word }}</span>
          <p v-else class="review-card__definition">{{ card.definition }}</p>
        </div>

        <section v-if="card.examples.length > 0" class="review-card__section">
          <h2 class="section-label">Examples</h2>
          <ul class="review-card__examples">
            <li v-for="example in card.examples" :key="example">{{ example }}</li>
          </ul>
        </section>

        <p v-if="card.dictionary.transcription" class="review-card__transcription">
          {{ card.dictionary.transcription }}
        </p>

        <section v-if="card.dictionary.meanings.length > 0" class="review-card__section">
          <h2 class="section-label">Dictionary</h2>
          <ol class="review-card__meanings">
            <li v-for="meaning in card.dictionary.meanings" :key="meaning">{{ formatMeaning(meaning) }}</li>
          </ol>
        </section>

        <section v-if="card.aiExample" class="review-card__section">
          <h2 class="section-label">AI Example</h2>
          <p class="review-card__notes">
            <template v-for="(part, index) in aiExampleParts" :key="index">
              <strong v-if="part.bold">{{ part.text }}</strong>
              <template v-else>{{ part.text }}</template>
            </template>
          </p>
        </section>

        <!-- Part of the answer: a topic tag gives the meaning away -->
        <div v-if="hasLabels" class="review-card__labels">
          <CategoryBadges :categories="card.categories" hide-default />
          <wa-tag v-for="tag in card.tags" :key="tag" size="s" pill>{{ tag }}</wa-tag>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Card } from '../types'
import { DEFAULT_CATEGORY } from '../../shared/categories'
import { formatMeaning } from '../utils/formatMeaning'
import { splitHighlight } from '../utils/highlightWord'
import CategoryBadges from './CategoryBadges.vue'

const { card } = defineProps<{
  card: Card
  isRevealed: boolean
  /** Asks for the word by its translation instead of the other way round */
  isReverse: boolean
}>()

// General is hidden like in the card lists, so a card with only General and no tags shows no label row
const hasLabels = computed<boolean>(() => card.tags.length > 0 || card.categories.some(category => category !== DEFAULT_CATEGORY))
const aiExampleParts = computed(() => splitHighlight(card.aiExample, card.word))
</script>

<style lang="scss" scoped>
.review-card {
  width: 100%;
  border-radius: var(--wa-border-radius-l);
  background-color: var(--wa-color-surface-default);
  border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  overflow: hidden;
}

.review-card__front {
  padding: var(--wa-space-xl);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--wa-space-m);
  // Keeps short words from collapsing the card while the answer is hidden.
  min-height: 8.75rem;
}

.review-card__reveal {
  overflow: hidden;
  max-height: 0;

  &.is-revealed {
    // max-height cannot animate to "none"; any value taller than the longest answer works.
    max-height: 125rem;
    transition: max-height var(--wa-transition-slow) var(--wa-transition-easing);
  }
}

.review-card__answer {
  border-top: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  padding: var(--wa-space-xl);
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-m);
}

.review-card__section {
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-xs);
}

.review-card__transcription {
  font-size: var(--wa-font-size-m);
  color: var(--wa-color-text-quiet);
  font-style: italic;
}

.review-card__labels {
  display: flex;
  flex-wrap: wrap;
  gap: var(--wa-space-2xs);
}

.review-card__meanings {
  margin: 0;
  padding-left: var(--wa-space-m);
  font-size: var(--wa-font-size-s);
  line-height: var(--wa-line-height-normal);

  li + li { margin-top: var(--wa-space-2xs); }
}

.review-card__word {
  font-size: var(--wa-font-size-2xl);
  font-weight: var(--wa-font-weight-bold);
}

.review-card__definition {
  font-size: var(--wa-font-size-l);
  line-height: var(--wa-line-height-condensed);
}

.review-card__examples {
  list-style: disc inside;
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-xs);

  li {
    font-size: var(--wa-font-size-s);
    color: var(--wa-color-text-quiet);
  }
}

.review-card__notes {
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-quiet);
  font-style: italic;
}

@media (max-width: #{$bp-mobile}) {
  .review-card__word {
    font-size: var(--wa-font-size-xl);
    overflow-wrap: anywhere;
  }
}
</style>
