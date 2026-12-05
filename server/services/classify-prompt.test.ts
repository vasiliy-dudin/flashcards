// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { buildClassifyPrompt, isClassifyResponse } from './classify-prompt.js'

const VALID_ITEM = { index: 1, isPhrasalVerb: false, isIdiomOrExpression: true, register: 'neutral', tags: ['Time'] }

describe('buildClassifyPrompt', () => {
  it('numbers the items and includes word, translation and current tags', () => {
    const prompt = buildClassifyPrompt(
      [{ index: 3, word: 'out of the blue', definition: 'неожиданно', currentTags: ['Time'] }],
      ['Time'],
    )

    expect(prompt).toContain('3. {"word":"out of the blue","translation":"неожиданно","currentTags":["Time"]}')
  })

  it('keeps quotes in user text from breaking the item line', () => {
    const prompt = buildClassifyPrompt([{ index: 1, word: 'say "cheese"', definition: 'улыбнуться', currentTags: [] }], [])

    expect(prompt).toContain('"word":"say \\"cheese\\""')
  })

  it('says so when there are no existing tags', () => {
    expect(buildClassifyPrompt([], [])).toContain('Existing tags: (none yet)')
  })
})

describe('isClassifyResponse', () => {
  it('accepts well-formed results', () => {
    expect(isClassifyResponse([VALID_ITEM])).toBe(true)
    expect(isClassifyResponse([])).toBe(true)
  })

  it.each([
    ['a non-array', VALID_ITEM],
    ['an unknown register', [{ ...VALID_ITEM, register: 'slang' }]],
    ['a fractional index', [{ ...VALID_ITEM, index: 1.5 }]],
    ['a missing flag', [{ ...VALID_ITEM, isPhrasalVerb: undefined }]],
    ['a non-string tag', [{ ...VALID_ITEM, tags: [42] }]],
  ])('rejects %s', (_label, value) => {
    expect(isClassifyResponse(value)).toBe(false)
  })
})
