<template>
  <main class="inbox">
    <header class="inbox__header">
      <h2 class="inbox__title">Inbox</h2>
      <span v-if="totalCount > 0" class="inbox__progress">
        {{ reviewedCount }} / {{ totalCount }}
      </span>
      <wa-switch
        class="inbox__autoplay-toggle"
        size="s"
        :checked="settingsStore.settings.autoPlayAudio"
        @change="toggleAutoPlay"
      >Auto-play</wa-switch>
    </header>

    <wa-callout v-if="persistError" class="inbox__persist-error" variant="danger" size="s">{{ persistError }}</wa-callout>

    <div v-if="!currentCard" class="inbox__empty">
      <p class="inbox__empty-text">All done for today!</p>
      <p class="inbox__empty-sub">Come back tomorrow for more cards.</p>
    </div>

    <template v-else>
      <div class="inbox__stage">
        <div class="inbox__card">
          <div class="inbox__card-front">
            <span v-if="!isReverse" class="inbox__word">{{ currentCard.word }}</span>
            <p v-else class="inbox__definition">{{ currentCard.definition }}</p>
            <div v-if="hasCardLabels" class="inbox__card-labels">
              <CategoryBadges :categories="currentCard.categories" hide-default />
              <wa-tag v-for="tag in currentCard.tags" :key="tag" size="s" pill>{{ tag }}</wa-tag>
            </div>
          </div>
          <AppButton v-if="!isRevealed" class="inbox__reveal-trigger" appearance="plain" @click="revealCard">
            <wa-icon slot="start" library="outline" name="eye" />
            Show answer
          </AppButton>
          <div class="inbox__card-reveal" :class="{ 'is-revealed': isRevealed }">
            <div class="inbox__card-reveal-inner">
              <div class="inbox__reveal-section">
                <span v-if="isReverse" class="inbox__word">{{ currentCard.word }}</span>
                <p v-else class="inbox__reveal-text">{{ currentCard.definition }}</p>
              </div>

              <section v-if="currentCard.examples.length > 0" class="inbox__reveal-section">
                <h3 class="section-label">Examples</h3>
                <ul class="inbox__examples">
                  <li v-for="example in currentCard.examples" :key="example">{{ example }}</li>
                </ul>
              </section>

              <p v-if="currentCard.dictionary.transcription" class="inbox__reveal-transcription">
                {{ currentCard.dictionary.transcription }}
              </p>

              <section v-if="currentCard.dictionary.meanings.length > 0" class="inbox__reveal-section">
                <h3 class="section-label">Dictionary</h3>
                <ol class="inbox__reveal-meanings">
                  <li v-for="meaning in currentCard.dictionary.meanings" :key="meaning">{{ formatMeaning(meaning) }}</li>
                </ol>
              </section>

              <section v-if="currentCard.aiExample" class="inbox__reveal-section">
                <h3 class="section-label">AI Example</h3>
                <p class="inbox__notes">
                  <template v-for="(part, index) in aiExampleParts" :key="index">
                    <strong v-if="part.bold">{{ part.text }}</strong>
                    <template v-else>{{ part.text }}</template>
                  </template>
                </p>
              </section>
            </div>
          </div>
        </div>
      </div>

      <div class="inbox__controls">
        <AppButton
          v-if="currentCard.audioUrl"
          @click.stop="playAudio"
        ><wa-icon slot="start" library="outline" name="play" />Play</AppButton>
        <CardActionMenu
          :card="(currentCard as Card)"
          size="m"
          @edit="editingCard = currentCard ?? null"
          @deleted="onCardDeleted"
          @updated="onCardUpdated"
        />
      </div>

      <div v-if="isRevealed" class="inbox__actions">
        <AppButton
          v-for="button in GRADE_BUTTONS"
          :key="button.grade"
          :variant="button.variant"
          appearance="filled"
          size="l"
          class="inbox__action-btn"
          @click="submitReview(button.grade)"
        >
          {{ button.label }}
          <span v-if="intervalLabels.get(button.grade)" class="inbox__action-interval">
            {{ intervalLabels.get(button.grade) }}
          </span>
        </AppButton>
      </div>
    </template>
    <CardEditModal
      v-if="editingCard"
      :card="editingCard"
      @saved="onCardEditSaved"
      @close="editingCard = null"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'
import { State } from 'ts-fsrs'
import type { Card } from '../types'
import { DEFAULT_CATEGORY } from '../../shared/categories'
import AppButton from '../components/AppButton.vue'
import CardActionMenu from '../components/CardActionMenu.vue'
import CategoryBadges from '../components/CategoryBadges.vue'
import CardEditModal from '../components/CardEditModal.vue'
import { useCardsStore } from '../stores/cards'
import { useSettingsStore } from '../stores/settings'
import {
  createFsrsScheduler,
  previewDueTimes,
  reviewCard,
  type CardSchedule,
  type FsrsGrade,
  type FsrsScheduler,
} from '../../shared/fsrs'
import { buildReviewQueue } from '../utils/buildReviewQueue'
import { formatInterval } from '../utils/formatInterval'
import {
  completeReview,
  pickNextCard,
  removeFromSession,
  replaceInSession,
  sessionSize,
  type ReviewSession,
} from '../utils/reviewSession'
import { splitHighlight } from '../utils/highlightWord'
import { formatMeaning } from '../utils/formatMeaning'
import { submitReview as submitReviewApi } from '../api/cards'
import { useOnline } from '../composables/useOnline'
import { addPendingReview } from '../lib/offline-store'
import { createReviewRequest, type ReviewRequest } from '../lib/review-request'
import { flushPendingReviews } from '../lib/review-flush'
import { FLUSH_REVIEWS_SYNC_TAG } from '../lib/sync'
import { loadAllData } from '../loadAllData'

const cardsStore = useCardsStore()
const settingsStore = useSettingsStore()
const { isOnline } = useOnline()

type ButtonVariant = 'danger' | 'neutral' | 'success' | 'brand'

const GRADE_BUTTONS: ReadonlyArray<{ grade: FsrsGrade; label: string; variant: ButtonVariant }> = [
  { grade: 1, label: 'Again', variant: 'danger' },
  { grade: 2, label: 'Hard', variant: 'neutral' },
  { grade: 3, label: 'Good', variant: 'success' },
  { grade: 4, label: 'Easy', variant: 'brand' },
]

const session = ref<ReviewSession>({ main: [], learning: [] })
const currentCard = ref<Card | undefined>(undefined)
const reviewedCount = ref(0)
const isRevealed = ref(false)

// General is hidden like in the card lists, so a card with only General and no tags shows no label row
const hasCardLabels = computed<boolean>(() => {
  const card = currentCard.value
  if (!card) return false
  return card.tags.length > 0 || card.categories.some(category => category !== DEFAULT_CATEGORY)
})
const persistError = ref('')
const editingCard = ref<Card | null>(null)
const scheduler = shallowRef<FsrsScheduler | null>(null)

const totalCount = computed<number>(() => reviewedCount.value + sessionSize(session.value))
const intervalLabels = computed<Map<FsrsGrade, string>>(() => {
  const labels = new Map<FsrsGrade, string>()
  if (!isRevealed.value || !currentCard.value || !scheduler.value) return labels
  const now = new Date()
  try {
    for (const [grade, dueAt] of previewDueTimes(scheduler.value, currentCard.value, now)) {
      labels.set(grade, formatInterval(dueAt.getTime() - now.getTime()))
    }
  } catch (err) {
    // Hints are optional: without them the buttons still work
    console.error('[InboxView] Failed to preview intervals:', currentCard.value.id, err)
  }
  return labels
})
const isReverse = computed<boolean>(() => settingsStore.settings.reviewInReverse)
const aiExampleParts = computed(() => splitHighlight(currentCard.value?.aiExample ?? '', currentCard.value?.word ?? ''))

onMounted(async () => {
  if (isOnline.value) {
    try {
      await flushPendingReviews()
      await loadAllData()
    } catch (err) {
      console.error('[InboxView] Flush/reload failed on mount:', err)
    }
  }
  const now = new Date()
  session.value = buildReviewQueue(cardsStore.cards, now, settingsStore.settings, cardsStore.newCardsIntroducedToday(now))
  showNextCard()
  try {
    scheduler.value = await createFsrsScheduler(settingsStore.settings)
  } catch (err) {
    // Online reviews are scheduled by the server; only offline reviews need this, and they report it themselves
    console.error('[InboxView] Failed to create FSRS scheduler:', err)
  }
})

function showNextCard(): void {
  currentCard.value = pickNextCard(session.value, new Date())
  isRevealed.value = false
}

function playAudio(): void {
  const url = currentCard.value?.audioUrl
  if (!url) return
  new Audio(url).play().catch(err => {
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

async function registerBackgroundSync(): Promise<void> {
  if (!('serviceWorker' in navigator)) return
  const sw = await navigator.serviceWorker.ready
  if ('sync' in sw) {
    await (sw.sync as { register: (tag: string) => Promise<void> }).register(FLUSH_REVIEWS_SYNC_TAG)
  }
}

async function saveReviewOnline(card: Card, request: ReviewRequest): Promise<Card | null> {
  try {
    return await submitReviewApi(card.id, request)
  } catch (err) {
    persistError.value = 'Could not save your review. Please try again.'
    console.error('[InboxView] Failed to save review:', card.id, err)
    return null
  }
}

// Offline the schedule is computed locally only to update this device; the server recomputes it on sync
async function saveReviewOffline(card: Card, request: ReviewRequest): Promise<CardSchedule | null> {
  if (!scheduler.value) {
    persistError.value = 'Offline review is unavailable. Check the FSRS settings.'
    return null
  }
  try {
    const input = { grade: request.rating, now: new Date(request.reviewTime), reviewId: request.reviewId, timeZone: request.timeZone }
    const { schedule } = reviewCard(scheduler.value, card, input)
    await addPendingReview({
      id: request.reviewId,
      cardId: card.id,
      reviewedAt: request.reviewTime,
      rating: request.rating,
      timeZone: request.timeZone,
    })
    return schedule
  } catch (err) {
    persistError.value = 'Could not save your review. Please try again.'
    console.error('[InboxView] Failed to queue offline review:', card.id, err)
    return null
  }
}

async function submitReview(grade: FsrsGrade): Promise<void> {
  const card = currentCard.value
  if (!card) return
  persistError.value = ''
  const request = createReviewRequest(grade, new Date())
  const saved = isOnline.value ? await saveReviewOnline(card, request) : await saveReviewOffline(card, request)
  if (!saved) return
  cardsStore.updateCard(card.id, saved)
  if (card.state === State.New) cardsStore.recordNewCardIntroduced(new Date())
  session.value = completeReview(session.value, { ...card, ...saved }, new Date())
  reviewedCount.value += 1
  showNextCard()
  if (!isOnline.value) {
    // The review is already queued; a failed sync registration only delays upload until the next Inbox visit
    registerBackgroundSync().catch((err: unknown) => {
      console.error('[InboxView] Background sync registration failed:', err)
    })
  }
}

function onCardDeleted(): void {
  if (!currentCard.value) return
  session.value = removeFromSession(session.value, currentCard.value.id)
  showNextCard()
}

// AI data arrives seconds later, possibly after the user graded the card and moved on, so only the
// card it belongs to is replaced; the revealed side stays open to show the new data.
function onCardUpdated(updated: Card): void {
  if (!currentCard.value) return
  if (updated.id !== currentCard.value.id) {
    session.value = replaceInSession(session.value, updated)
    return
  }
  if (updated.archived || !updated.inReview) {
    onCardDeleted()
    return
  }
  session.value = replaceInSession(session.value, updated)
  currentCard.value = updated
}

function onCardEditSaved(updated: Card): void {
  editingCard.value = null
  session.value = replaceInSession(session.value, updated)
  if (currentCard.value?.id === updated.id) currentCard.value = updated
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

.inbox__header {
  width: 100%;
  max-width: var(--content-max-width);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.inbox__title {
  font-size: var(--wa-font-size-l);
  font-weight: var(--wa-font-weight-bold);
}

.inbox__progress {
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-quiet);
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

.inbox__stage {
  width: 100%;
  max-width: var(--content-max-width);
}

.inbox__card {
  width: 100%;
  border-radius: var(--wa-border-radius-l);
  background-color: var(--wa-color-surface-default);
  border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  overflow: hidden;
}

.inbox__card-front {
  padding: var(--wa-space-xl);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--wa-space-m);
  // Keeps short words from collapsing the card while the answer is hidden.
  min-height: 8.75rem;
}

// A full-width strip along the bottom edge of the card, not a free-standing button
.inbox__reveal-trigger {
  width: 100%;
  border-top: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
}

.inbox__reveal-trigger::part(button) {
  width: 100%;
  border-radius: 0;
}

.inbox__card-reveal {
  overflow: hidden;
  max-height: 0;

  &.is-revealed {
    // max-height cannot animate to "none"; any value taller than the longest answer works.
    max-height: 125rem;
    transition: max-height var(--wa-transition-slow) var(--wa-transition-easing);
  }
}

.inbox__card-reveal-inner {
  border-top: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  padding: var(--wa-space-xl);
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-m);
}

.inbox__reveal-section {
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-xs);
}

.inbox__reveal-text {
  font-size: var(--wa-font-size-s);
  line-height: var(--wa-line-height-normal);
}

.inbox__reveal-transcription {
  font-size: var(--wa-font-size-m);
  color: var(--wa-color-text-quiet);
  font-style: italic;
}

.inbox__card-labels {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--wa-space-2xs);
}

.inbox__reveal-meanings {
  margin: 0;
  padding-left: var(--wa-space-m);
  font-size: var(--wa-font-size-s);
  line-height: var(--wa-line-height-normal);

  li + li { margin-top: var(--wa-space-2xs); }
}

.inbox__word {
  font-size: var(--wa-font-size-2xl);
  font-weight: var(--wa-font-weight-bold);
}

.inbox__definition {
  font-size: var(--wa-font-size-m);
  line-height: var(--wa-line-height-normal);
}

.inbox__examples {
  list-style: disc inside;
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-xs);

  li {
    font-size: var(--wa-font-size-s);
    color: var(--wa-color-text-quiet);
  }
}

.inbox__notes {
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-quiet);
  font-style: italic;
}

.inbox__actions {
  display: flex;
  gap: var(--wa-space-m);
  width: 100%;
  max-width: var(--content-max-width);
}

.inbox__autoplay-toggle {
  color: var(--wa-color-text-quiet);
}

.inbox__controls {
  width: 100%;
  max-width: var(--content-max-width);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--wa-space-xs);
  min-height: var(--wa-form-control-height);
}

.inbox__persist-error {
  width: 100%;
  max-width: var(--content-max-width);
}

.inbox__action-btn {
  flex: 1;
  min-width: 0;
}

// Two-line label (grade + next interval), so the button grows instead of keeping the control height
.inbox__action-btn::part(button) {
  height: auto;
  padding-block: var(--wa-space-s);
}

.inbox__action-btn::part(label) {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--wa-space-2xs);
}

.inbox__action-interval {
  font-size: var(--wa-font-size-2xs);
  font-weight: var(--wa-font-weight-normal);
  opacity: 0.8;
}

@media (max-width: #{$bp-mobile}) {
  .inbox {
    padding: var(--wa-space-m);
    gap: var(--wa-space-m);
  }

  .inbox__header,
  .inbox__stage,
  .inbox__actions,
  .inbox__controls,
  .inbox__persist-error {
    max-width: 100%;
  }

  .inbox__word {
    font-size: var(--wa-font-size-xl);
    overflow-wrap: anywhere;
  }

  .inbox__actions {
    gap: var(--wa-space-xs);
  }

  // Four grade buttons must share a narrow screen instead of keeping their content width
  .inbox__action-btn::part(button) {
    padding-inline: var(--wa-space-xs);
  }
}
</style>
