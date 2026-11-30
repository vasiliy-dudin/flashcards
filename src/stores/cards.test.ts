import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useCardsStore } from './cards'

const MORNING = new Date(2026, 10, 30, 9, 0)
const EVENING = new Date(2026, 10, 30, 21, 0)
const NEXT_MORNING = new Date(2026, 11, 1, 9, 0)

describe('new cards introduced today', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('adds each newly answered card to the count loaded from the server', () => {
    const store = useCardsStore()
    store.setNewCardsIntroducedToday(3, MORNING)
    store.recordNewCardIntroduced(EVENING)
    expect(store.newCardsIntroducedToday(EVENING)).toBe(4)
  })

  it('starts from zero on the next local day', () => {
    const store = useCardsStore()
    store.setNewCardsIntroducedToday(3, MORNING)
    expect(store.newCardsIntroducedToday(NEXT_MORNING)).toBe(0)
    store.recordNewCardIntroduced(NEXT_MORNING)
    expect(store.newCardsIntroducedToday(NEXT_MORNING)).toBe(1)
  })
})
