<template>
  <nav class="sidebar" :class="{ 'sidebar--mobile-open': uiStore.sidebarOpen }">
    <SidebarSearch />

    <section class="sidebar__section">
      <router-link to="/" class="sidebar__nav-item">
        <wa-icon library="outline" name="refresh-cw" />Review
        <wa-badge v-if="inboxTotalCount > 0" class="sidebar__count" variant="neutral" appearance="filled" pill>
          {{ inboxDueCount }} of {{ inboxTotalCount }}
        </wa-badge>
      </router-link>
    </section>

    <SidebarDecks />
    <SidebarCategories />
    <SidebarTags />

    <p v-if="!isOnline" class="sidebar__offline-banner">You're offline</p>

    <div class="sidebar__footer">
      <router-link to="/settings" class="sidebar__nav-item"><wa-icon library="outline" name="settings" />Settings</router-link>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useCardsStore } from '../stores/cards'
import { useSettingsStore } from '../stores/settings'
import { useUiStore } from '../stores/ui'
import { useOnline } from '../composables/useOnline'
import { buildReviewQueue } from '../utils/buildReviewQueue'
import { isCardInReview } from '../utils/cardStatus'
import { sessionSize } from '../utils/reviewSession'
import SidebarCategories from './SidebarCategories.vue'
import SidebarDecks from './SidebarDecks.vue'
import SidebarSearch from './SidebarSearch.vue'
import SidebarTags from './SidebarTags.vue'

const { isOnline } = useOnline()
const uiStore = useUiStore()
const cardsStore = useCardsStore()
const { cards } = storeToRefs(cardsStore)
const { settings } = storeToRefs(useSettingsStore())

const inboxDueCount = computed<number>(() => {
  const now = new Date()
  return sessionSize(buildReviewQueue(cards.value, now, settings.value, cardsStore.newCardsIntroducedToday(now)))
})
const inboxTotalCount = computed<number>(() => cards.value.filter(isCardInReview).length)
</script>

<style lang="scss" scoped>
nav {
  display: flex;
  flex-direction: column;
  min-height: 100%;
}

.sidebar__footer {
  margin-top: auto;
  border-top: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  padding-top: var(--wa-space-xs);
  padding-bottom: var(--wa-space-xs);
}

.sidebar__offline-banner {
  margin: auto var(--wa-space-s) var(--wa-space-xs);
  padding: var(--wa-space-xs) var(--wa-space-s);
  font-size: var(--wa-font-size-2xs);
  color: var(--wa-color-text-quiet);
  background-color: var(--wa-color-neutral-fill-quiet);
  border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  border-radius: var(--wa-border-radius-s);
  text-align: center;
}

@media (max-width: #{$bp-mobile}) {
  nav {
    position: fixed;
    top: 0;
    left: 0;
    height: 100%;
    z-index: var(--z-index-sidebar);
    transform: translateX(-100%);
    transition: transform var(--wa-transition-slow) var(--wa-transition-easing);
    box-shadow: var(--wa-shadow-m);
    overflow-y: auto;

    &.sidebar--mobile-open {
      transform: translateX(0);
    }
  }
}
</style>
