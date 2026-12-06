import { describe, expect, it } from 'vitest'
import { formatMeaning } from './formatMeaning'

describe('formatMeaning', () => {
  it('removes a leading number with a dot', () => {
    expect(formatMeaning('1. Have a friendly relationship')).toBe('Have a friendly relationship')
  })

  it('removes a leading number with a bracket', () => {
    expect(formatMeaning('12) To begin a journey')).toBe('To begin a journey')
  })

  it('keeps a meaning without a number unchanged', () => {
    expect(formatMeaning('Lasting for a very short time')).toBe('Lasting for a very short time')
  })

  it('keeps numbers that are part of the meaning', () => {
    expect(formatMeaning('3D printing technology')).toBe('3D printing technology')
    expect(formatMeaning('2.5 litres of water')).toBe('2.5 litres of water')
  })
})
