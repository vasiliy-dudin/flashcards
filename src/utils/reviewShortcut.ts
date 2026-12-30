import type { FsrsGrade } from '../../shared/fsrs'

export type ReviewShortcut = { action: 'reveal' } | { action: 'grade'; grade: FsrsGrade }

const GRADE_KEYS: ReadonlyMap<string, FsrsGrade> = new Map([['1', 1], ['2', 2], ['3', 3], ['4', 4]])
const REVEAL_KEY = ' '
const TEXT_FIELD_SELECTOR = 'input:not([type="checkbox"]), textarea, select'
// Space already presses these when they are focused
const SPACE_PRESSED_SELECTOR = 'button, a, input[type="checkbox"], [role="button"]'
// Keys belong to an open dialog or menu, not to the card behind it
const OPEN_OVERLAY_SELECTOR = 'wa-dialog[open], wa-dropdown[open]'

/** Returns what a key press means on the review screen, or null when it is not a shortcut there. */
export function readReviewShortcut(event: KeyboardEvent, isRevealed: boolean): ReviewShortcut | null {
  if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return null
  if (document.querySelector(OPEN_OVERLAY_SELECTOR) !== null) return null
  // The path starts at the real control, also inside the shadow root of a wa-* component
  const target = event.composedPath()[0]
  const focused = target instanceof Element ? target : null
  if (focused?.matches(TEXT_FIELD_SELECTOR)) return null
  if (!isRevealed) {
    return event.key === REVEAL_KEY && !focused?.matches(SPACE_PRESSED_SELECTOR) ? { action: 'reveal' } : null
  }
  const grade = GRADE_KEYS.get(event.key)
  return grade === undefined ? null : { action: 'grade', grade }
}
