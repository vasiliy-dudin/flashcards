import { describe, expect, it } from 'vitest'
import { isTagInTree } from './tags'

describe('isTagInTree', () => {
  it('matches the root tag and tags nested under it', () => {
    expect(isTagInTree('Phrasal-verb', 'Phrasal-verb')).toBe(true)
    expect(isTagInTree('Phrasal-verb/Get', 'Phrasal-verb')).toBe(true)
  })

  it('does not match a tag that only starts with the same letters, or a parent', () => {
    expect(isTagInTree('Getaway', 'Get')).toBe(false)
    expect(isTagInTree('Phrasal-verb', 'Phrasal-verb/Get')).toBe(false)
  })
})
