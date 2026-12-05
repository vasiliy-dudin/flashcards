// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { categorizeByRules, categorizeWithAi, detectPhrasalVerb, detectRegisterMarker, extractBaseVerb, extractKeywords } from './category-rules'
import type { AiCategoryVerdict } from './category-rules'

describe('detectPhrasalVerb', () => {
  it.each([
    'pass out', 'get back to', 'put up with', 'look forward', 'come across as', 'carry out',
    'get on with (somebody)', 'have (someone) on', 'have it out with (someone)',
    'run it by (someone)', 'talked me into it', 'has it in for me', 'bubbling away', 'to get by',
  ])('recognises "%s"', (word) => {
    expect(detectPhrasalVerb(word)).toBe('yes')
  })

  it.each([
    'get a life', 'get the chance', 'get on my nerves', 'take up time', 'let alone',
    'run out of time', 'get hold of', 'catch her eye', 'out of the blue', 'down to earth',
    'I\'m off', 'a soft touch', 'interest rate', 'faint', 'lump (verb)', '',
  ])('rejects "%s"', (word) => {
    expect(detectPhrasalVerb(word)).toBe('no')
  })

  it.each(['rifle through', 'hard up', 'deep down'])('reports "%s" as ambiguous', (word) => {
    expect(detectPhrasalVerb(word)).toBe('ambiguous')
  })
})

describe('extractBaseVerb', () => {
  it.each([
    ['get over', 'get'],
    ['Get your act together', 'get'],
    ['had a laugh', 'have'],
    ['went bankrupt', 'go'],
    ['not getting anywhere', 'get'],
    ['not lift a finger', 'lift'],
    ['living beyond one\'s / your means', 'live'],
    ['tighten one\'s/your belt', 'tighten'],
    ['give (somebody) a hard time', 'give'],
    ['let off', 'let'],
    ['let someone down', 'let'],
    ['given up', 'give'],
    ['seeing to', 'see'],
  ])('finds the verb in "%s"', (word, verb) => {
    expect(extractBaseVerb(word)).toBe(verb)
  })

  it.each([
    'faint', 'lump (verb)', 'interest rate', 'spare time', 'out of the blue', 'I could use',
    'be made redundant', 'was taken aback',
  ])('returns null for "%s"', (word) => {
    expect(extractBaseVerb(word)).toBeNull()
  })

  it.each(['let alone', 'Let alone', 'given that', 'having said that', 'seeing as', 'talking of'])(
    'returns null for the fixed phrase "%s"',
    (word) => {
      expect(extractBaseVerb(word)).toBeNull()
      expect(detectPhrasalVerb(word)).toBe('no')
    },
  )
})

describe('extractKeywords', () => {
  it.each([
    ['got over it', ['get', 'over']],
    ['make up for lost time', ['make', 'up', 'for', 'lost', 'time']],
    ['out of the blue', ['out', 'of', 'blue']],
    ['get your own back', ['get', 'own', 'back']],
    ['get on with (someone)', ['get', 'on', 'with']],
    ['talked me into it', ['talk', 'into']],
    ['on and on', ['on']],
  ])('finds the keywords of "%s"', (word, keywords) => {
    expect(extractKeywords(word)).toEqual(keywords)
  })

  it('keeps the leading word as written when it is not a verb', () => {
    expect(extractKeywords('let alone')).toEqual(['let', 'alone'])
    expect(extractKeywords('hard up')).toEqual(['hard', 'up'])
  })

  it('returns nothing for a single word', () => {
    expect(extractKeywords('affluent')).toEqual([])
    expect(extractKeywords('lump (verb)')).toEqual([])
  })
})

describe('detectRegisterMarker', () => {
  it('finds a formal label in brackets', () => {
    expect(detectRegisterMarker('состоятельный, богатый (формально)')).toBe('formal')
    expect(detectRegisterMarker('без гроша, бедный (литературно)')).toBe('formal')
  })

  it('finds an informal label in brackets', () => {
    expect(detectRegisterMarker('богатый (сленг)')).toBe('informal')
    expect(detectRegisterMarker('поторопись (разг.)')).toBe('informal')
  })

  it('ignores labels outside brackets', () => {
    expect(detectRegisterMarker('формально, официально')).toBeNull()
  })

  it('ignores ordinary bracketed notes', () => {
    expect(detectRegisterMarker('требовательный (о работе/человеке)')).toBeNull()
  })

  it('returns null when both labels are present', () => {
    expect(detectRegisterMarker('слово (формально) (разг.)')).toBeNull()
  })
})

describe('categorizeByRules', () => {
  it('marks a phrasal verb', () => {
    expect(categorizeByRules('pass out', 'потерять сознание')).toEqual(['Phrasal Verbs'])
  })

  it('adds the register label from the translation', () => {
    expect(categorizeByRules('get by', 'обходиться (разг.)')).toEqual(['Phrasal Verbs', 'Informal'])
    expect(categorizeByRules('affluent', 'богатый (формально)')).toEqual(['Formal'])
  })

  it('leaves ambiguous phrasal verbs and idioms to AI', () => {
    expect(categorizeByRules('rifle through', 'копаться в')).toEqual(['General'])
    expect(categorizeByRules('out of the blue', 'неожиданно')).toEqual(['General'])
  })
})

describe('categorizeWithAi', () => {
  const NEUTRAL: AiCategoryVerdict = { isPhrasalVerb: false, isIdiomOrExpression: false, register: 'neutral' }

  it('keeps a rule phrasal verb even when AI disagrees', () => {
    expect(categorizeWithAi('pass out', 'потерять сознание', NEUTRAL)).toEqual(['Phrasal Verbs'])
  })

  it('lets AI decide only an ambiguous phrasal-verb shape', () => {
    expect(categorizeWithAi('rifle through', 'копаться в', { ...NEUTRAL, isPhrasalVerb: true })).toEqual(['Phrasal Verbs'])
    expect(categorizeWithAi('get a life', 'займись делом', { ...NEUTRAL, isPhrasalVerb: true, isIdiomOrExpression: true }))
      .toEqual(['Idioms & Expressions'])
  })

  it('does not call a phrasal verb an idiom as well', () => {
    expect(categorizeWithAi('pass out', 'потерять сознание', { ...NEUTRAL, isIdiomOrExpression: true }))
      .toEqual(['Phrasal Verbs'])
  })

  it('accepts an idiom only for a multi-word item', () => {
    expect(categorizeWithAi('out of the blue', 'неожиданно', { ...NEUTRAL, isIdiomOrExpression: true }))
      .toEqual(['Idioms & Expressions'])
    expect(categorizeWithAi('lump (verb)', 'смириться', { ...NEUTRAL, isIdiomOrExpression: true })).toEqual(['General'])
  })

  it('prefers the register label in the translation over AI', () => {
    expect(categorizeWithAi('affluent', 'богатый (формально)', { ...NEUTRAL, register: 'informal' })).toEqual(['Formal'])
  })

  it('takes the register from AI when the translation has no label', () => {
    expect(categorizeWithAi('loaded', 'богатый', { ...NEUTRAL, register: 'informal' })).toEqual(['Informal'])
  })

  it('falls back to General when nothing applies', () => {
    expect(categorizeWithAi('interest rate', 'процентная ставка', NEUTRAL)).toEqual(['General'])
  })
})
