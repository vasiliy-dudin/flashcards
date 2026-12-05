import { defineStore } from 'pinia'
import { ref } from 'vue'

export const VIEW_MODES = ['grid', 'table'] as const
export type ViewMode = typeof VIEW_MODES[number]
/** How card lists are split into sections; a union so more groupings can be added later */
export type CardGrouping = 'none' | 'verb'

export const useUiStore = defineStore('ui', () => {
  const viewMode = ref<ViewMode>('grid')
  const groupBy = ref<CardGrouping>('none')
  const sidebarOpen = ref(false)

  function setViewMode(mode: ViewMode): void {
    viewMode.value = mode
  }

  function setGroupBy(grouping: CardGrouping): void {
    groupBy.value = grouping
  }

  function closeSidebar(): void {
    sidebarOpen.value = false
  }

  function toggleSidebar(): void {
    sidebarOpen.value = !sidebarOpen.value
  }

  return { viewMode, setViewMode, groupBy, setGroupBy, sidebarOpen, closeSidebar, toggleSidebar }
})
