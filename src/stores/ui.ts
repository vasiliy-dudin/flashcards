import { defineStore } from 'pinia'
import { ref } from 'vue'

/** How card lists are split into sections; a union so more groupings can be added later */
export type CardGrouping = 'none' | 'verb'

export const useUiStore = defineStore('ui', () => {
  const groupBy = ref<CardGrouping>('none')
  const sidebarOpen = ref(false)

  function setGroupBy(grouping: CardGrouping): void {
    groupBy.value = grouping
  }

  function closeSidebar(): void {
    sidebarOpen.value = false
  }

  function toggleSidebar(): void {
    sidebarOpen.value = !sidebarOpen.value
  }

  return { groupBy, setGroupBy, sidebarOpen, closeSidebar, toggleSidebar }
})
