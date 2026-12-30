<template>
  <div class="review-actions">
    <AppButton
      v-if="!isRevealed"
      variant="brand"
      appearance="accent"
      size="l"
      class="review-actions__btn"
      @click="emit('reveal')"
    >
      <wa-icon slot="start" library="outline" name="eye" />
      <span>Show answer <kbd class="review-actions__shortcut">Space</kbd></span>
    </AppButton>
    <template v-else>
      <AppButton
        v-for="button in GRADE_BUTTONS"
        :key="button.grade"
        :variant="button.variant"
        appearance="filled"
        size="l"
        class="review-actions__btn"
        @click="emit('grade', button.grade)"
      >
        <span>{{ button.label }} <kbd class="review-actions__shortcut">{{ button.grade }}</kbd></span>
        <span v-if="intervalLabels.get(button.grade)" class="review-actions__interval">
          {{ intervalLabels.get(button.grade) }}
        </span>
      </AppButton>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { FsrsGrade } from '../../shared/fsrs'
import AppButton from './AppButton.vue'

type ButtonVariant = 'danger' | 'neutral' | 'success' | 'brand'

const GRADE_BUTTONS: ReadonlyArray<{ grade: FsrsGrade; label: string; variant: ButtonVariant }> = [
  { grade: 1, label: 'Again', variant: 'danger' },
  { grade: 2, label: 'Hard', variant: 'neutral' },
  { grade: 3, label: 'Good', variant: 'success' },
  { grade: 4, label: 'Easy', variant: 'brand' },
]

defineProps<{
  isRevealed: boolean
  /** When the card would return, by grade; empty when it could not be computed */
  intervalLabels: ReadonlyMap<FsrsGrade, string>
}>()
const emit = defineEmits<{
  reveal: []
  grade: [grade: FsrsGrade]
}>()
</script>

<style lang="scss" scoped>
.review-actions {
  display: flex;
  gap: var(--wa-space-m);
  width: 100%;
}

.review-actions__btn {
  flex: 1;
  min-width: 0;
}

// Two-line label (grade + next interval), so the button grows instead of keeping the control height
.review-actions__btn::part(button) {
  height: auto;
  padding-block: var(--wa-space-s);
}

.review-actions__btn::part(label) {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--wa-space-2xs);
}

.review-actions__interval {
  font-size: var(--wa-font-size-xs);
  font-weight: var(--wa-font-weight-normal);
}

.review-actions__shortcut {
  font-size: var(--wa-font-size-2xs);
  vertical-align: middle;

  // A touch screen has no keys to press
  @media (hover: none) {
    display: none;
  }
}

@media (max-width: #{$bp-mobile}) {
  .review-actions {
    gap: var(--wa-space-xs);
  }

  // Four grade buttons must share a narrow screen instead of keeping their content width
  .review-actions__btn::part(button) {
    padding-inline: var(--wa-space-xs);
  }
}
</style>
