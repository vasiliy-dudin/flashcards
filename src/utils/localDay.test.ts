import { describe, expect, it } from 'vitest'
import { startOfLocalDay, startOfNextLocalDay } from './localDay'

describe('localDay', () => {
  it('returns local midnight of the same and the next day', () => {
    const lateEvening = new Date(2026, 11, 31, 23, 30)
    expect(startOfLocalDay(lateEvening)).toEqual(new Date(2026, 11, 31))
    expect(startOfNextLocalDay(lateEvening)).toEqual(new Date(2027, 0, 1))
  })
})
