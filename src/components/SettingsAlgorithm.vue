<template>
  <wa-details class="settings-algorithm" summary="Advanced: scheduling algorithm">
    <div class="settings-algorithm__body">
      <AppInput
        class="settings-item--number"
        label="Target retention rate"
        hint="Probability of recall at each review (0.5–0.99). Higher = more frequent reviews."
        type="number"
        :min="MIN_RETENTION"
        :max="MAX_RETENTION"
        step="0.01"
        :model-value="String(settings.fsrsTargetRetention)"
        @change="onRetentionChange"
      />

      <div class="settings-item">
        <AppTextarea
          label="Parameters"
          hint="21 space-separated values. Changing these affects how intervals are calculated."
          :rows="3"
          :model-value="settings.fsrsParameters.join(' ')"
          @change="onParametersChange"
        />
        <p v-if="parametersError" class="settings-note settings-note--error">{{ parametersError }}</p>
      </div>

      <AppInput
        class="settings-item settings-item--number"
        label="Max interval"
        hint="Maximum days between reviews"
        type="number"
        min="1"
        max="3650"
        step="1"
        :model-value="String(settings.maxIntervalDays)"
        @change="onMaxIntervalChange"
      >
        <template #end>days</template>
      </AppInput>

      <SettingsSwitch
        class="settings-item"
        label="Apply fuzzing"
        hint="When enabled, this adds some random variation to due dates to prevent cards from sticking together."
        :model-value="settings.applyFuzzing"
        @update:model-value="settingsStore.updateSettings({ applyFuzzing: $event })"
      />
    </div>
  </wa-details>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useSettingsStore } from '../stores/settings'
import { DEFAULT_SETTINGS } from '../types'
import AppInput from './AppInput.vue'
import AppTextarea from './AppTextarea.vue'
import SettingsSwitch from './SettingsSwitch.vue'

const MIN_RETENTION = 0.5
const MAX_RETENTION = 0.99
const PARAMETER_COUNT = DEFAULT_SETTINGS.fsrsParameters.length

const settingsStore = useSettingsStore()
const { settings } = storeToRefs(settingsStore)
const parametersError = ref<string | null>(null)

function onRetentionChange(raw: string): void {
  const retention = parseFloat(raw)
  if (isNaN(retention)) return
  settingsStore.updateSettings({ fsrsTargetRetention: Math.min(MAX_RETENTION, Math.max(MIN_RETENTION, retention)) })
}

function onMaxIntervalChange(raw: string): void {
  const days = parseInt(raw, 10)
  if (!isNaN(days)) settingsStore.updateSettings({ maxIntervalDays: days })
}

/** Saves the parameters only when there are as many as the algorithm needs. */
function onParametersChange(raw: string): void {
  const parameters = raw.trim().split(/[\s,]+/).map(Number).filter(value => !isNaN(value))
  if (parameters.length !== PARAMETER_COUNT) {
    parametersError.value = `Expected ${PARAMETER_COUNT} values, got ${parameters.length}.`
    return
  }
  parametersError.value = null
  settingsStore.updateSettings({ fsrsParameters: parameters })
}
</script>

<style lang="scss" scoped>
// Same frame as the sections around it
.settings-algorithm {
  --spacing: var(--wa-space-l);

  border-radius: var(--wa-border-radius-l);
}

.settings-algorithm::part(base) {
  background: none;
}

.settings-algorithm__body {
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-m);
}
</style>
