<template>
  <main class="login">
    <div class="login__card">
      <h1 class="login__title">Flashcards</h1>

      <form class="login__form" @submit.prevent="handleSubmit">
        <AppInput
          v-model="password"
          label="Password"
          type="password"
          autocomplete="current-password"
          password-toggle
          autofocus
          :disabled="isLoading"
        />
        <wa-callout v-if="error" variant="danger" size="s">{{ error }}</wa-callout>
        <AppButton variant="brand" appearance="accent" type="submit" :disabled="isLoading || !password" class="login__submit">
          {{ isLoading ? 'Signing in…' : 'Sign in' }}
        </AppButton>
      </form>
    </div>
  </main>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { usePageTitle } from '../composables/usePageTitle'
import { useAuthStore } from '../stores/auth'
import { loadAllData } from '../loadAllData'
import AppButton from '../components/AppButton.vue'
import AppInput from '../components/AppInput.vue'

const authStore = useAuthStore()
const router = useRouter()
usePageTitle(() => 'Sign in')

const password = ref('')
const error = ref('')
const isLoading = ref(false)

async function handleSubmit(): Promise<void> {
  error.value = ''
  isLoading.value = true
  try {
    await authStore.login(password.value)
    await loadAllData()
    await router.push('/')
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Sign in failed'
  } finally {
    isLoading.value = false
  }
}
</script>

<style lang="scss" scoped>
.login {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  padding: var(--wa-space-m);
  background-color: var(--wa-color-surface-lowered);
}

.login__card {
  width: 100%;
  // Narrow enough to read as a sign-in card, wide enough for the password field.
  max-width: 22.5rem;
  background-color: var(--wa-color-surface-default);
  border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  border-radius: var(--wa-border-radius-l);
  padding: var(--wa-space-xl);
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-l);
  box-shadow: var(--wa-shadow-m);
}

.login__title {
  font-size: var(--wa-font-size-xl);
  font-weight: var(--wa-font-weight-bold);
  text-align: center;
}

.login__form {
  display: flex;
  flex-direction: column;
  gap: var(--wa-space-s);
}

.login__submit {
  width: 100%;
}
</style>
