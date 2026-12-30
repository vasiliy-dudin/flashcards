<template>
  <div class="inbox">
    <header class="inbox__row inbox__header">
      <h1 class="inbox__title">Review</h1>
      <wa-switch
        class="inbox__autoplay-toggle"
        size="s"
        :checked="settingsStore.settings.autoPlayAudio"
        @change="toggleAutoPlay"
      >Auto-play</wa-switch>
      <div v-if="totalCount > 0" class="inbox__progress">
        <wa-progress-bar class="inbox__progress-bar" label="Cards reviewed" :value="progressPercent" />
        <span>{{ reviewedCount }} / {{ totalCount }}</span>
      </div>
    </header>

    <wa-callout v-if="saveError" class="inbox__row" variant="danger" size="s">{{ saveError }}</wa-callout>

    <div v-if="!currentCard" class="inbox__empty">
      <p class="inbox__empty-text">All done for today!</p>
      <p class="inbox__empty-sub">Come back tomorrow for more cards.</p>
    </div>

    <template v-else>
      <ReviewCard class="inbox__row" :card="currentCard" :is-revealed="isRevealed" :is-reverse="settingsStore.settings.reviewInReverse" />

      <div class="inbox__row inbox__controls">
        <AppButton v-if="currentCard.audioUrl" @click="playAudio">
          <wa-icon slot="start" library="outline" name="play" />Play
        </AppButton>
        <CardActionMenu
          :card="currentCard"
          size="m"
          @edit="editingCard = currentCard ?? null"
          @deleted="dropCurrentCard"
          @updated="applyCardUpdate"
        />
      </div>

      <ReviewActions
        class="inbox__row"
        :is-revealed="isRevealed"
        :interval-labels="intervalLabels"
        @reveal="revealCard"
        @grade="submitReview"
      />
    </template>
    <CardEditModal v-if="editingCard" :card="editingCard" @saved="onCardEditSaved" @close="editingCard = null" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { Card } from '../types'
import AppButton from '../components/AppButton.vue'
import CardActionMenu from '../components/CardActionMenu.vue'
import CardEditModal from '../components/CardEditModal.vue'
import ReviewActions from '../components/ReviewActions.vue'
import ReviewCard from '../components/ReviewCard.vue'
import { useOnline } from '../composables/useOnline'
import { usePageTitle } from '../composables/usePageTitle'
import { useReviewSession } from '../composables/useReviewSession'
import { flushPendingReviews } from '../lib/review-flush'
import { loadAllData } from '../loadAllData'
import { useSettingsStore } from '../stores/settings'
import { readReviewShortcut } from '../utils/reviewShortcut'

const settingsStore = useSettingsStore()
const { isOnline } = useOnline()
usePageTitle(() => 'Review')
const {
  currentCard, isRevealed, reviewedCount, totalCount, saveError, intervalLabels,
  start, submitReview, dropCurrentCard, applyCardUpdate,
} = useReviewSession()

const editingCard = ref<Card | null>(null)
const progressPercent = computed<number>(() => (totalCount.value === 0 ? 0 : (reviewedCount.value / totalCount.value) * 100))

onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))

onMounted(async () => {
  if (isOnline.value) {
    try {
      await flushPendingReviews()
      await loadAllData()
    } catch (err) {
      console.error('[InboxView] Flush/reload failed on mount:', err)
    }
  }
  await start()
})

function onKeydown(event: KeyboardEvent): void {
  if (!currentCard.value) return
  const shortcut = readReviewShortcut(event, isRevealed.value)
  if (shortcut === null) return
  // Space would also scroll the page
  event.preventDefault()
  if (shortcut.action === 'reveal') revealCard()
  else void submitReview(shortcut.grade)
}

function playAudio(): void {
  const url = currentCard.value?.audioUrl
  if (!url) return
  new Audio(url).play().catch((err: unknown) => {
    console.error('[InboxView] Audio playback failed:', currentCard.value?.word, err)
  })
}

function toggleAutoPlay(): void {
  settingsStore.updateSettings({ autoPlayAudio: !settingsStore.settings.autoPlayAudio })
}

function revealCard(): void {
  isRevealed.value = true
  if (settingsStore.settings.autoPlayAudio) playAudio()
}

function onCardEditSaved(updated: Card): void {
  editingCard.value = null
  applyCardUpdate(updated)
}
</script>

<style lang="scss" scoped>
.inbox {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--wa-space-xl);
  gap: var(--wa-space-l);
  height: 100%;
}

.inbox__row {
  // The page is one screen high: a long answer must make it scroll, not squeeze and cut off the card
  flex-shrink: 0;
  width: 100%;
  max-width: var(--content-max-width);
}

.inbox__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--wa-space-s);
}

.inbox__title {
  font-size: var(--wa-font-size-l);
  font-weight: var(--wa-font-weight-bold);
}

.inbox__autoplay-toggle {
  color: var(--wa-color-text-quiet);
}

.inbox__progress {
  display: flex;
  align-items: center;
  gap: var(--wa-space-s);
  flex-basis: 100%;
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-quiet);
}

.inbox__progress-bar {
  --track-height: var(--wa-space-2xs);

  flex: 1;
}

.inbox__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--wa-space-s);
  margin-top: var(--wa-space-4xl);
}

.inbox__empty-text {
  font-size: var(--wa-font-size-xl);
  font-weight: var(--wa-font-weight-semibold);
}

.inbox__empty-sub {
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-quiet);
}

.inbox__controls {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--wa-space-xs);
  min-height: var(--wa-form-control-height);
}

@media (max-width: #{$bp-mobile}) {
  .inbox {
    padding: var(--wa-space-m);
    gap: var(--wa-space-m);
  }

  .inbox__row {
    max-width: 100%;
  }
}
</style>
