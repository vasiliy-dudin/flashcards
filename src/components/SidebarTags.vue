<template>
  <section class="sidebar__section">
    <p class="section-label sidebar__section-title">Tags</p>
    <ul class="sidebar__list">
      <li v-if="untaggedCount > 0">
        <router-link :to="UNTAGGED_PATH" class="sidebar__nav-item">
          <wa-icon library="outline" name="tag" /><span>Untagged</span>
          <wa-badge class="sidebar__count" variant="neutral" appearance="filled" pill>{{ untaggedCount }}</wa-badge>
        </router-link>
      </li>
      <TagItem
        v-for="node in tagTreeNodes"
        :key="node.path"
        :path="node.path"
        :label="node.label"
        :depth="node.depth"
        :card-count="node.cardCount"
        @delete="onDeleteTag(node.path)"
      />
      <li v-if="tagTreeNodes.length === 0" class="sidebar__empty">No tags yet</li>
    </ul>
    <div v-if="deletingTag !== null" class="sidebar__confirm">
      <span>{{ deleteConfirmText }}</span>
      <div class="sidebar__confirm-actions">
        <AppButton size="s" @click="deletingTag = null">Cancel</AppButton>
        <AppButton variant="danger" appearance="accent" size="s" @click="handleDeleteConfirm">Yes</AppButton>
      </div>
    </div>
    <wa-callout v-if="deleteError" class="sidebar__error" variant="danger" size="s">{{ deleteError }}</wa-callout>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { deleteTag } from '../api/tags'
import { TAG_ROUTE_PREFIX, UNTAGGED_PATH } from '../router/paths'
import { useCardsStore } from '../stores/cards'
import { useTagsStore } from '../stores/tags'
import type { Card } from '../types'
import { isTagInTree, TAG_HIERARCHY_SEPARATOR } from '../../shared/tags'
import AppButton from './AppButton.vue'
import TagItem from './TagItem.vue'

interface TagTreeNode {
  path: string
  label: string
  depth: number
  cardCount: number
}

const route = useRoute()
const router = useRouter()
const tagsStore = useTagsStore()
const cardsStore = useCardsStore()

const deletingTag = ref<string | null>(null)
const deleteError = ref('')

// Archived cards are hidden in the lists by default, so the badges count only active cards
const activeCards = computed<Card[]>(() => cardsStore.cards.filter(card => !card.archived))

const untaggedCount = computed<number>(() => activeCards.value.filter(card => card.tags.length === 0).length)

const activeCountByTag = computed<Map<string, number>>(() => {
  const counts = new Map<string, number>()
  for (const card of activeCards.value) {
    for (const tag of card.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  return counts
})

const tagTreeNodes = computed<TagTreeNode[]>(() =>
  [...tagsStore.tags]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(tag => {
      const segments = tag.name.split(TAG_HIERARCHY_SEPARATOR)
      return { path: tag.name, label: segments.at(-1) ?? tag.name, depth: segments.length - 1, cardCount: activeCountByTag.value.get(tag.name) ?? 0 }
    }),
)

// Counts archived cards too, because the tag is removed from them as well
const deleteConfirmText = computed<string>(() => {
  const name = deletingTag.value ?? ''
  const affected = cardsStore.cards.filter(card => card.tags.some(tag => isTagInTree(tag, name))).length
  const hasNested = tagsStore.tags.some(tag => tag.name !== name && isTagInTree(tag.name, name))
  const what = hasNested ? `tag "${name}" and the tags inside it` : `tag "${name}"`
  return `Remove ${what} from ${affected} card${affected === 1 ? '' : 's'}? The cards stay.`
})

function onDeleteTag(name: string): void {
  deleteError.value = ''
  deletingTag.value = name
}

function isViewingTagTree(name: string): boolean {
  const viewedTag = route.params.name
  return route.path.startsWith(TAG_ROUTE_PREFIX) && typeof viewedTag === 'string' && isTagInTree(viewedTag, name)
}

async function handleDeleteConfirm(): Promise<void> {
  const name = deletingTag.value
  if (name === null) return
  deletingTag.value = null
  try {
    const changedCards = await deleteTag(name)
    changedCards.forEach(card => cardsStore.updateCard(card.id, card))
    tagsStore.removeTagTree(name)
    if (isViewingTagTree(name)) await router.push('/')
  } catch (err) {
    deleteError.value = 'Could not delete the tag. Try again.'
    console.error('[SidebarTags] Tag delete failed:', name, err)
  }
}
</script>
