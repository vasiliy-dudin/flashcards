import { describe, expect, it } from 'vitest'
import { formatInterval } from './formatInterval'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

describe('formatInterval', () => {
  it.each([
    [0, '1m'],
    [MINUTE, '1m'],
    [10 * MINUTE, '10m'],
    [59 * MINUTE, '59m'],
    [5 * HOUR, '5h'],
    [DAY, '1d'],
    [29 * DAY, '29d'],
    [60 * DAY, '2mo'],
    [364 * DAY, '11mo'],
    [365 * DAY, '1y'],
    [438 * DAY, '1.2y'],
  ])('formats %i ms as %s', (ms, expected) => {
    expect(formatInterval(ms)).toBe(expected)
  })
})
