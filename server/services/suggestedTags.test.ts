// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { mergeSuggestedTags } from './suggestedTags.js'

describe('mergeSuggestedTags', () => {
  it('keeps the card tags first and adds the suggestions', () => {
    expect(mergeSuggestedTags(['Work'], ['Money'], ['Money', 'Work'])).toEqual(['Work', 'Money'])
  })

  it('adds at most two tags', () => {
    expect(mergeSuggestedTags([], ['Money', 'Work', 'Time'], [])).toEqual(['Money', 'Work'])
  })

  it('spells a suggestion like the existing tag', () => {
    expect(mergeSuggestedTags([], ['money', 'conflict and warfare'], ['Money', 'Conflict-and-warfare']))
      .toEqual(['Money', 'Conflict-and-warfare'])
  })

  it('writes a new tag in the existing style', () => {
    expect(mergeSuggestedTags([], ['  weather and climate '], [])).toEqual(['Weather-and-climate'])
  })

  it('skips tags the card already has, repeats, blanks and category-like tags', () => {
    expect(mergeSuggestedTags(['People'], ['people', 'Idiom', ' ', 'Health', 'health'], ['People', 'Health']))
      .toEqual(['People', 'Health'])
  })

  it('never removes or renames the card tags', () => {
    expect(mergeSuggestedTags(['phrasal-verbs', 'my tag'], [], ['Phrasal-verbs'])).toEqual(['phrasal-verbs', 'my tag'])
  })
})
