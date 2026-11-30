<template>
  <AppInput
    class="wa-visually-hidden-label"
    label="Search"
    type="search"
    size="s"
    with-clear
    :placeholder="placeholder"
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
import AppInput from './AppInput.vue'

withDefaults(defineProps<{ modelValue: string; placeholder?: string }>(), {
  placeholder: 'Search…',
})
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
</script>
