// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { isCategoryLikeTag, isWordCategory, normalizeCategories, toggleCategory } from './categories'

describe('isWordCategory', () => {
  it('accepts a known category', () => {
    expect(isWordCategory('Phrasal Verbs')).toBe(true)
  })

  it('rejects unknown values', () => {
    expect(isWordCategory('Slang')).toBe(false)
    expect(isWordCategory(42)).toBe(false)
  })
})

describe('normalizeCategories', () => {
  it('returns General when nothing is given', () => {
    expect(normalizeCategories([])).toEqual(['General'])
  })

  it('returns General when only unknown values are given', () => {
    expect(normalizeCategories(['Slang', null])).toEqual(['General'])
  })

  it('drops General when another category is present', () => {
    expect(normalizeCategories(['General', 'Informal'])).toEqual(['Informal'])
  })

  it('removes duplicates and keeps the canonical order', () => {
    expect(normalizeCategories(['Informal', 'Idioms & Expressions', 'Informal']))
      .toEqual(['Idioms & Expressions', 'Informal'])
  })
})

describe('isCategoryLikeTag', () => {
  it.each([
    'Idiom', 'Phrasal-verb', 'Phrasal-verb/Get', 'phrasal-verbs', 'phrasal verbs/motion', 'formal', 'Informal',
    'Idioms & Expressions', 'slang',
  ])('treats "%s" as a category', (tag) => {
    expect(isCategoryLikeTag(tag)).toBe(true)
  })

  it.each(['People', 'Money', 'Conflict-and-warfare', 'Health/Formal-care', 'Expressionism', ''])(
    'treats "%s" as a topic',
    (tag) => {
      expect(isCategoryLikeTag(tag)).toBe(false)
    },
  )
})

describe('toggleCategory', () => {
  it('replaces General with the first specific category', () => {
    expect(toggleCategory(['General'], 'Formal', true)).toEqual(['Formal'])
  })

  it('adds a category in the canonical order', () => {
    expect(toggleCategory(['Informal'], 'Phrasal Verbs', true)).toEqual(['Phrasal Verbs', 'Informal'])
  })

  it('clears the specific categories when General is ticked', () => {
    expect(toggleCategory(['Phrasal Verbs', 'Informal'], 'General', true)).toEqual(['General'])
  })

  it('falls back to General when the last category is unticked', () => {
    expect(toggleCategory(['Formal'], 'Formal', false)).toEqual(['General'])
    expect(toggleCategory(['General'], 'General', false)).toEqual(['General'])
  })
})
