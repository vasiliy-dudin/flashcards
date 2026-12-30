<template>
  <article
    class="card-item"
    :class="{ 'card-item--not-in-review': dueBadge.variant === 'inactive' }"
    @click="emit('open', card)"
  >
    <header class="card-item__header">
      <!-- The click bubbles to the tile, which opens the card -->
      <button type="button" class="text-button card-item__word">{{ card.word }}</button>
      <wa-badge
        class="card-item__badge"
        :variant="DUE_BADGE_STYLE[dueBadge.variant].variant"
        :appearance="DUE_BADGE_STYLE[dueBadge.variant].appearance"
        pill
      >{{ dueBadge.label }}</wa-badge>
    </header>

    <p v-if="settingsStore.settings.showTranslation" class="card-item__definition">{{ card.definition }}</p>

    <footer class="card-item__footer">
      <div class="card-item__tags">
        <CategoryBadges :categories="card.categories" hide-default />
        <wa-tag v-for="tag in card.tags" :key="tag" size="s" pill>{{ leafSegment(tag) }}</wa-tag>
      </div>
      <div class="card-item__footer-actions" @click.stop>
        <ClassificationWarning :card-id="card.id" />
        <span v-if="aiActivity" class="card-item__spinner" role="status">
          <wa-spinner />
          <span class="wa-visually-hidden">{{ aiActivity }}</span>
        </span>
        <AppButton
          v-else
          appearance="plain"
          size="s"
          :disabled="!card.audioUrl"
          @click="playAudio"
        ><wa-icon library="outline" name="play" label="Play pronunciation" /></AppButton>
        <CardActionMenu :card="card" appearance="plain" @edit="showEditModal = true" />
      </div>
    </footer>
  </article>

  <CardEditModal
    v-if="showEditModal"
    :card="card"
    @saved="showEditModal = false"
    @close="showEditModal = false"
  />
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Card } from '../types'
import { formatDate } from '../utils/formatDate'
import { getCardDueStatus, getDaysOverdue, isCardInReview, NOT_IN_REVIEW_LABEL } from '../utils/cardStatus'
import { useSettingsStore } from '../stores/settings'
import { useCardsStore } from '../stores/cards'
import AppButton from './AppButton.vue'
import CardActionMenu from './CardActionMenu.vue'
import CategoryBadges from './CategoryBadges.vue'
import ClassificationWarning from './ClassificationWarning.vue'
import CardEditModal from './CardEditModal.vue'

interface DueBadge {
  label: string
  variant: 'overdue' | 'due' | 'future' | 'inactive'
}

const { card } = defineProps<{ card: Card }>()
const emit = defineEmits<{ open: [card: Card] }>()

const settingsStore = useSettingsStore()
const cardsStore = useCardsStore()
const showEditModal = ref(false)

const aiActivity = computed<string | null>(() => cardsStore.aiActivityLabel(card.id))

function leafSegment(tagPath: string): string {
  return tagPath.split('/').at(-1) ?? tagPath
}

const DUE_BADGE_STYLE: Record<DueBadge['variant'], { variant: 'warning' | 'neutral'; appearance: 'filled' | 'outlined' }> = {
  // Neutral: after a break most cards are overdue, and red on all of them would stand out from nothing
  overdue: { variant: 'neutral', appearance: 'filled' },
  due: { variant: 'warning', appearance: 'filled' },
  future: { variant: 'neutral', appearance: 'filled' },
  // Outlined instead of filled so it reads as "no schedule" rather than another due date
  inactive: { variant: 'neutral', appearance: 'outlined' },
}

const dueBadge = computed<DueBadge>(() => {
  if (!isCardInReview(card)) return { label: NOT_IN_REVIEW_LABEL, variant: 'inactive' }
  const status = getCardDueStatus(card.dueDate)
  if (status === 'overdue') return { label: `${getDaysOverdue(card.dueDate)}d overdue`, variant: 'overdue' }
  if (status === 'due') return { label: 'Due today', variant: 'due' }
  return { label: formatDate(card.dueDate), variant: 'future' }
})

function playAudio(): void {
  if (!card.audioUrl) return
  new Audio(card.audioUrl).play().catch(err => {
    console.error('[CardItem] Audio playback failed:', card.word, err)
  })
}
</script>

<style lang="scss" scoped>
.card-item {
  background-color: var(--wa-color-surface-default);
  border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  border-radius: var(--wa-border-radius-m);
  padding: var(--wa-space-m);
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-s);
  height: 100%;
  transition: border-color var(--wa-transition-normal) var(--wa-transition-easing);
  cursor: pointer;

  &:hover {
    border-color: var(--wa-color-brand-fill-loud);
  }
}

.card-item__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--wa-space-xs);
}

.card-item__word {
  font-size: var(--wa-font-size-l);
  font-weight: var(--wa-font-weight-bold);
  color: var(--wa-color-text-normal);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-item__badge {
  flex-shrink: 0;
}

.card-item--not-in-review .card-item__word {
  color: var(--wa-color-text-quiet);
}

.card-item__definition {
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-quiet);
  line-height: var(--wa-line-height-normal);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.card-item__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--wa-space-xs);
  margin-top: auto;
}

.card-item__tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--wa-space-2xs);
  overflow: hidden;
}

.card-item__footer-actions {
  display: flex;
  align-items: center;
  gap: var(--wa-space-2xs);
  flex-shrink: 0;
}

.card-item__spinner {
  // Same footprint as the small play button it replaces, so the footer does not shift.
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--wa-form-control-height);
  flex-shrink: 0;
}
</style>
