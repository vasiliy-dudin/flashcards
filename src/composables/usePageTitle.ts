import { watchEffect } from 'vue'

const APP_NAME = 'Flashcards'

/** Shows the screen's name in the browser tab and history, and keeps it current (e.g. after a deck rename). */
export function usePageTitle(getTitle: () => string): void {
  watchEffect(() => {
    document.title = `${getTitle()} · ${APP_NAME}`
  })
}
