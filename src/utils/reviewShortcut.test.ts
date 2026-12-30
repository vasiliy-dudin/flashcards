import { afterEach, describe, expect, it } from 'vitest'
import { readReviewShortcut, type ReviewShortcut } from './reviewShortcut'

/** Presses a key on the element and returns how the review screen would read it. */
function press(key: string, isRevealed: boolean, target: Element = document.body, init: KeyboardEventInit = {}): ReviewShortcut | null {
  let result: ReviewShortcut | null = null
  function onKeydown(event: KeyboardEvent): void {
    result = readReviewShortcut(event, isRevealed)
  }
  document.addEventListener('keydown', onKeydown)
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, ...init }))
  document.removeEventListener('keydown', onKeydown)
  return result
}

function add(html: string): Element {
  document.body.innerHTML = html
  const element = document.body.firstElementChild
  if (element === null) throw new Error('No element in the test markup')
  return element
}

describe('readReviewShortcut', () => {
  afterEach(() => { document.body.innerHTML = '' })

  it('reveals the answer with Space', () => {
    expect(press(' ', false)).toEqual({ action: 'reveal' })
  })

  it('grades with 1–4 only after the answer is shown', () => {
    expect(press('3', true)).toEqual({ action: 'grade', grade: 3 })
    expect(press('3', false)).toBeNull()
    expect(press('5', true)).toBeNull()
  })

  it('ignores held keys and browser shortcuts', () => {
    expect(press('1', true, document.body, { repeat: true })).toBeNull()
    expect(press('1', true, document.body, { ctrlKey: true })).toBeNull()
  })

  it('leaves typing in a text field alone', () => {
    expect(press('1', true, add('<input type="search">'))).toBeNull()
    expect(press(' ', false, add('<textarea></textarea>'))).toBeNull()
  })

  it('lets Space press a focused button, and still grades from it', () => {
    const button = add('<button>Play</button>')
    expect(press(' ', false, button)).toBeNull()
    expect(press('2', true, button)).toEqual({ action: 'grade', grade: 2 })
  })

  it('does nothing while a dialog or a menu is open', () => {
    add('<wa-dialog open></wa-dialog>')
    expect(press(' ', false)).toBeNull()
    add('<wa-dropdown open></wa-dropdown>')
    expect(press('1', true)).toBeNull()
  })
})
