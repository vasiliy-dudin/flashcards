<template>
  <div class="category-field" role="group" :aria-labelledby="labelId">
    <span :id="labelId" class="category-field__label">Categories</span>
    <div class="category-field__options">
      <wa-checkbox
        v-for="category in WORD_CATEGORIES"
        :key="category"
        :checked="modelValue.includes(category)"
        :disabled="disabled || isOnlyDefault(category)"
        @change="emit('update:modelValue', toggleCategory(modelValue, category, !modelValue.includes(category)))"
      >{{ category }}</wa-checkbox>
    </div>
    <p class="category-field__hint">General is used when nothing else applies. AI classification in bulk keeps what you set here.</p>
  </div>
</template>

<script setup lang="ts">
import { useId } from 'vue'
import { DEFAULT_CATEGORY, toggleCategory, WORD_CATEGORIES, type WordCategory } from '../../shared/categories'

const { modelValue, disabled = false } = defineProps<{
  modelValue: WordCategory[]
  disabled?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: WordCategory[]] }>()
const labelId = useId()

// A card always has a category, so General cannot be unticked while it is the only one
function isOnlyDefault(category: WordCategory): boolean {
  return category === DEFAULT_CATEGORY && modelValue.length === 1 && modelValue[0] === DEFAULT_CATEGORY
}
</script>

<style lang="scss" scoped>
// Label and hint mirror wa-input's (as in TagsInput), so the group matches the other form controls.
.category-field {
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-xs);
}

.category-field__label {
  font-size: var(--wa-font-size-m);
  font-weight: var(--wa-form-control-label-font-weight);
  line-height: var(--wa-form-control-label-line-height);
  color: var(--wa-form-control-label-color);
}

.category-field__options {
  display: flex;
  flex-wrap: wrap;
  gap: var(--wa-space-xs) var(--wa-space-m);
}

.category-field__hint {
  font-size: var(--wa-font-size-smaller);
  font-weight: var(--wa-form-control-hint-font-weight);
  line-height: var(--wa-form-control-hint-line-height);
  color: var(--wa-form-control-hint-color);
}
</style>
