<template>
  <template v-if="authStore.isAuthenticated">
    <AppButton class="app-burger" appearance="filled-outlined" @click="uiStore.toggleSidebar()">
      <wa-icon name="bars" label="Open menu" />
    </AppButton>

    <div
      v-if="uiStore.sidebarOpen"
      class="app-backdrop"
      aria-hidden="true"
      @click="uiStore.closeSidebar()"
    />

    <AppSidebar />
    <main class="app-main">
      <router-view />
    </main>
    <wa-toast placement="bottom-end" />
  </template>
  <router-view v-else />
</template>

<script setup lang="ts">
import { watch, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import AppSidebar from './components/AppSidebar.vue'
import AppButton from './components/AppButton.vue'
import { useSettingsStore } from './stores/settings'
import { useAuthStore } from './stores/auth'
import { useUiStore } from './stores/ui'

const settingsStore = useSettingsStore()
const authStore = useAuthStore()
const uiStore = useUiStore()
const route = useRoute()

const WEB_AWESOME_THEME_CLASS = 'wa-theme-default'
const WEB_AWESOME_DARK_CLASS = 'wa-dark'

document.documentElement.classList.add(WEB_AWESOME_THEME_CLASS)

watchEffect(() => {
  document.documentElement.classList.toggle(WEB_AWESOME_DARK_CLASS, settingsStore.settings.theme === 'dark')
})

watch(route, () => {
  uiStore.closeSidebar()
})

watch(
  () => uiStore.sidebarOpen,
  (open) => { document.body.style.overflow = open ? 'hidden' : '' },
)
</script>

<style lang="scss" scoped>
.app-burger {
  display: none;

  @media (max-width: #{$bp-mobile}) {
    display: inline-block;
    position: fixed;
    top: max(var(--wa-space-s), env(safe-area-inset-top, 0px));
    left: max(var(--wa-space-s), env(safe-area-inset-left, 0px));
    z-index: var(--z-index-sidebar);
  }
}

.app-backdrop {
  position: fixed;
  inset: 0;
  background: var(--wa-color-overlay-modal);
  z-index: var(--z-index-overlay);
}
</style>
