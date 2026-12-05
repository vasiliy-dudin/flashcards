import { describe, expect, it } from 'vitest'
import { categoryPath, categoryVerbPath, tagPath } from './paths'

describe('tagPath', () => {
  it('encodes the hierarchy separator', () => {
    expect(tagPath('Phrasal-verb/Get')).toBe('/tag/Phrasal-verb%2FGet')
  })
})

describe('categoryPath', () => {
  it('encodes spaces and the ampersand in the category name', () => {
    expect(categoryPath('Idioms & Expressions')).toBe('/category/Idioms%20%26%20Expressions')
    expect(categoryPath('Formal')).toBe('/category/Formal')
  })
})

describe('categoryVerbPath', () => {
  it('adds the verb as a query parameter', () => {
    expect(categoryVerbPath('Phrasal Verbs', 'get')).toBe('/category/Phrasal%20Verbs?verb=get')
  })
})
