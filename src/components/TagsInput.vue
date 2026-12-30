<template>
  <div class="tags-field">
    <label :for="inputId" class="tags-field__label">{{ label }}</label>
    <wa-popup
      :active="showDropdown"
      placement="bottom-start"
      :distance="POPUP_DISTANCE_PX"
      sync="width"
      flip
      shift
    >
      <div slot="anchor" class="tags-input" @click="onContainerClick">
        <wa-tag
          v-for="tag in modelValue"
          :key="tag"
          size="s"
          pill
          with-remove
          @mousedown.stop
          @click.stop
          @wa-remove="removeTag(tag)"
        >{{ tag }}</wa-tag>
        <input
          :id="inputId"
          ref="inputRef"
          v-model="draft"
          class="tags-input__field"
          type="text"
          placeholder="Add tag…"
          :disabled="disabled"
          @focus="onFocus"
          @keydown="onKeydown"
          @blur="onBlur"
        />
      </div>
      <ul class="tags-input__dropdown" role="listbox">
        <li
          v-for="(suggestion, i) in filteredSuggestions"
          :key="suggestion"
          :class="['tags-input__suggestion', { 'tags-input__suggestion--active': i === activeIndex }]"
          role="option"
          @mousedown.prevent="selectSuggestion(suggestion)"
        >
          {{ suggestion }}
        </li>
      </ul>
    </wa-popup>
    <span v-if="hint" class="tags-field__hint">{{ hint }}</span>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, useId } from 'vue'

const props = defineProps<{
  modelValue: string[]
  label: string
  hint?: string
  suggestions?: string[]
  disabled?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>()

const MAX_SUGGESTIONS = 8
// Gap between the field and the suggestion list, matching wa-dropdown's default distance.
const POPUP_DISTANCE_PX = 4

const inputId = useId()
const draft = ref('')
const inputRef = ref<HTMLInputElement | null>(null)
const activeIndex = ref(-1)
const inputFocused = ref(false)

const filteredSuggestions = computed((): string[] => {
  if (!props.suggestions?.length) return []
  const selectedLower = props.modelValue.map(t => t.toLowerCase())
  const available = props.suggestions.filter(s => !selectedLower.includes(s.toLowerCase()))
  if (!draft.value) return available.slice(0, MAX_SUGGESTIONS)
  const query = draft.value.toLowerCase()
  return available.filter(s => s.toLowerCase().startsWith(query)).slice(0, MAX_SUGGESTIONS)
})

const showDropdown = computed((): boolean => inputFocused.value && filteredSuggestions.value.length > 0)

watch(draft, () => { activeIndex.value = -1 })

function onFocus(): void {
  inputFocused.value = true
}

// A tag typed but not confirmed with Enter is kept, e.g. when the user goes straight to the save button
function onBlur(): void {
  inputFocused.value = false
  confirmDraft()
}

function onContainerClick(e: MouseEvent): void {
  // Only focus the input when clicking on the container background or chips,
  // not when clicking the remove button (it has @click.stop and handles itself).
  if (e.target !== inputRef.value) {
    inputRef.value?.focus()
  }
}

function confirmDraft(): void {
  const tag = draft.value.trim()
  const isDuplicate = props.modelValue.some(t => t.toLowerCase() === tag.toLowerCase())
  if (tag && !isDuplicate) {
    emit('update:modelValue', [...props.modelValue, tag])
  }
  draft.value = ''
}

function selectSuggestion(suggestion: string): void {
  const isDuplicate = props.modelValue.some(t => t.toLowerCase() === suggestion.toLowerCase())
  if (!isDuplicate) {
    emit('update:modelValue', [...props.modelValue, suggestion])
  }
  activeIndex.value = -1
  // The typed beginning was only a search for the suggestion; blur would add it as a tag of its own
  draft.value = ''
  inputRef.value?.blur()
}

function removeTag(tag: string): void {
  emit('update:modelValue', props.modelValue.filter(t => t !== tag))
}

function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    activeIndex.value = Math.min(activeIndex.value + 1, filteredSuggestions.value.length - 1)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    activeIndex.value = Math.max(activeIndex.value - 1, -1)
  } else if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault()
    if (activeIndex.value >= 0) {
      selectSuggestion(filteredSuggestions.value[activeIndex.value])
    } else {
      confirmDraft()
    }
  } else if (e.key === 'Backspace' && draft.value === '') {
    const last = props.modelValue.at(-1)
    if (last !== undefined) removeTag(last)
  }
}
</script>

<style lang="scss" scoped>
// Label and hint mirror wa-input's, so this field matches the other form controls.
.tags-field {
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-xs);
}

.tags-field__label {
  font-size: var(--wa-font-size-m);
  font-weight: var(--wa-form-control-label-font-weight);
  line-height: var(--wa-form-control-label-line-height);
  color: var(--wa-form-control-label-color);
}

.tags-field__hint {
  font-size: var(--wa-font-size-smaller);
  font-weight: var(--wa-form-control-hint-font-weight);
  line-height: var(--wa-form-control-hint-line-height);
  color: var(--wa-form-control-hint-color);
}

// Mirrors the outlined wa-input field, so the tag editor reads as one of the form controls.
.tags-input {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--wa-space-2xs);
  min-height: var(--wa-form-control-height);
  padding: var(--wa-space-2xs) var(--wa-form-control-padding-inline);
  background-color: var(--wa-form-control-background-color);
  border: var(--wa-form-control-border-width) var(--wa-form-control-border-style) var(--wa-form-control-border-color);
  border-radius: var(--wa-form-control-border-radius);
  outline: var(--wa-focus-ring-style) var(--wa-focus-ring-width) transparent;
  outline-offset: var(--wa-focus-ring-offset);
  cursor: text;
  transition: outline-color var(--wa-transition-fast) var(--wa-transition-easing);

  &:focus-within {
    outline-color: var(--wa-color-focus);
  }

  &:has(:disabled) {
    cursor: not-allowed;
    opacity: 0.5;
  }
}

.tags-input__field {
  flex: 1;
  min-width: 0;
  // Web Awesome native styles give a bare input the full control height; here the wrapper owns it.
  height: auto;
  background: transparent;
  border: none;
  outline: none;
  color: var(--wa-form-control-value-color);
  font: inherit;
  font-size: var(--wa-font-size-m);
  line-height: var(--wa-form-control-value-line-height);

  &::placeholder {
    color: var(--wa-form-control-placeholder-color);
  }
}

// Shown through wa-popup, which renders in the top layer, so the list also sits above a modal wa-dialog.
.tags-input__dropdown {
  // Fits the eight suggestions shown at most (MAX_SUGGESTIONS) without scrolling.
  --tags-input-dropdown-max-height: 18rem;

  max-height: var(--tags-input-dropdown-max-height);
  overflow-y: auto;
  list-style: none;
  padding: var(--wa-space-2xs);
  background-color: var(--wa-color-surface-raised);
  border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  border-radius: var(--wa-border-radius-m);
  box-shadow: var(--wa-shadow-m);
}

.tags-input__suggestion {
  padding: var(--wa-space-xs) var(--wa-space-s);
  border-radius: var(--wa-border-radius-s);
  font-size: var(--wa-font-size-s);
  color: var(--wa-color-text-normal);
  cursor: pointer;

  &:hover,
  &--active {
    background-color: var(--wa-color-neutral-fill-quiet);
  }
}
</style>
