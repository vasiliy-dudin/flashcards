<template>
  <section class="sidebar__section">
    <p class="section-label sidebar__section-title">Categories</p>
    <ul class="sidebar__list">
      <li v-for="category in WORD_CATEGORIES" :key="category">
        <!-- Active state is set by hand: the router ignores the query, so every verb link would look active -->
        <router-link
          :to="categoryPath(category)"
          class="sidebar__nav-item"
          active-class=""
          exact-active-class=""
          :class="{ 'is-active': isCurrent(category, null) }"
        >
          <wa-icon library="outline" name="shapes" /><span>{{ category }}</span>
          <wa-badge class="sidebar__count" variant="neutral" appearance="filled" pill>
            {{ cardsInCategory(category).length }}
          </wa-badge>
        </router-link>
        <!-- Verbs open with their category, so the list stays short everywhere else -->
        <ul v-if="currentCategory === category && verbGroups.length > 0" class="sidebar__list">
          <li v-for="group in verbGroups" :key="group.verb">
            <router-link
              :to="categoryVerbPath(category, group.verb)"
              class="sidebar__nav-item sidebar-categories__verb"
              active-class=""
              exact-active-class=""
              :class="{ 'is-active': isCurrent(category, group.verb) }"
            >
              <span>{{ group.verb }}</span>
              <wa-badge class="sidebar__count" variant="neutral" appearance="filled" pill>{{ group.count }}</wa-badge>
            </router-link>
          </li>
        </ul>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { isWordCategory, WORD_CATEGORIES, type WordCategory } from '../../shared/categories'
import { CATEGORY_ROUTE_PREFIX, categoryPath, categoryVerbPath, VERB_QUERY_KEY } from '../router/paths'
import { useCardsStore } from '../stores/cards'
import type { Card } from '../types'
import { countCardsByVerb, MIN_VERB_GROUP_SIZE, type VerbCount } from '../utils/card-groups'

// Only these categories hold verb expressions worth grouping
const VERB_GROUPED_CATEGORIES: readonly WordCategory[] = ['Phrasal Verbs', 'Idioms & Expressions']

const route = useRoute()
const cardsStore = useCardsStore()

// Archived cards are hidden in the list by default, so the badges count only visible ones
const visibleCards = computed<Card[]>(() => cardsStore.cards.filter(card => !card.archived))

function cardsInCategory(category: WordCategory): Card[] {
  return visibleCards.value.filter(card => card.categories.includes(category))
}

const currentCategory = computed<WordCategory | null>(() => {
  const name = route.params.name
  return route.path.startsWith(CATEGORY_ROUTE_PREFIX) && isWordCategory(name) ? name : null
})

const currentVerb = computed<string | null>(() => {
  const verb = route.query[VERB_QUERY_KEY]
  return typeof verb === 'string' ? verb : null
})

const verbGroups = computed<VerbCount[]>(() => {
  const category = currentCategory.value
  if (category === null || !VERB_GROUPED_CATEGORIES.includes(category)) return []
  return countCardsByVerb(cardsInCategory(category)).filter(group => group.count >= MIN_VERB_GROUP_SIZE)
})

function isCurrent(category: WordCategory, verb: string | null): boolean {
  return currentCategory.value === category && currentVerb.value === verb
}
</script>

<style lang="scss" scoped>
// Indented like a nested tag, with the text where the category name starts
.sidebar-categories__verb {
  padding-left: calc(var(--wa-space-m) * 2 + var(--wa-space-xs));
}
</style>
