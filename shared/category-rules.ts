import { normalizeCategories, type WordCategory } from './categories'
import {
  BASE_VERBS,
  FORMAL_MARKERS,
  INFORMAL_MARKERS,
  IRREGULAR_VERB_FORMS,
  KEYWORD_STOP_WORDS,
  LEADING_FILLER_WORDS,
  NON_VERB_HEADS,
  NOT_VERB_LED_EXPRESSIONS,
  PARTICLES,
  PLACEHOLDERS,
} from './category-rules-data'

/** 'ambiguous': phrasal-verb shape, but the first word is not a known verb ("rifle through", "hard up"). */
export type PhrasalVerbVerdict = 'yes' | 'no' | 'ambiguous'
export type RegisterMarker = 'formal' | 'informal'

const NEUTRAL_REGISTER = 'neutral'

/** What AI says about a card; only used where the rules cannot decide. */
export interface AiCategoryVerdict {
  isPhrasalVerb: boolean
  isIdiomOrExpression: boolean
  register: RegisterMarker | typeof NEUTRAL_REGISTER
}

const NO_AI_VERDICT: AiCategoryVerdict = { isPhrasalVerb: false, isIdiomOrExpression: false, register: NEUTRAL_REGISTER }

const REGISTER_CATEGORIES: Readonly<Record<RegisterMarker, WordCategory>> = {
  formal: 'Formal',
  informal: 'Informal',
}
const MIN_EXPRESSION_TOKENS = 2
const TOKEN_JOINER = ' '
const BRACKETED_TEXT = /\([^)]*\)/g
const BRACKETED_CONTENT = /\(([^)]*)\)/g
const TOKEN_SEPARATOR = /[\s/]+/
const NON_LETTER_RUN = /[^\p{L}]+/u
const EDGE_PUNCTUATION = /^[^\p{L}']+|[^\p{L}']+$/gu
const TYPOGRAPHIC_APOSTROPHE = /’/g
const SUFFIX_ING = 'ing'
const SUFFIX_ED = 'ed'
const SUFFIX_IED = 'ied'
const SUFFIX_IES = 'ies'
const SUFFIX_ES = 'es'
const SUFFIX_S = 's'

// Bracketed notes are dropped: "(someone)" is an object slot, "lump (verb)" is a part-of-speech note
function tokenizeExpression(word: string): string[] {
  const tokens = word
    .toLowerCase()
    .replace(TYPOGRAPHIC_APOSTROPHE, '\'')
    .replace(BRACKETED_TEXT, ' ')
    .split(TOKEN_SEPARATOR)
    .map(token => token.replace(EDGE_PUNCTUATION, ''))
    .filter(token => token.length > 0)
  const firstMeaningful = tokens.findIndex(token => !LEADING_FILLER_WORDS.has(token))
  return firstMeaningful === -1 ? [] : tokens.slice(firstMeaningful)
}

// Fixed phrases that only look verb-led ("let alone") are excluded by exact match
function isVerbExpressionCandidate(tokens: readonly string[]): boolean {
  return tokens.length >= MIN_EXPRESSION_TOKENS && !NOT_VERB_LED_EXPRESSIONS.has(tokens.join(TOKEN_JOINER))
}

function withoutDoubledEnding(stem: string): string {
  const lastIndex = stem.length - 1
  return lastIndex > 0 && stem[lastIndex] === stem[lastIndex - 1] ? stem.slice(0, lastIndex) : stem
}

// Possible base forms of a regular inflection: "getting" → gett/gette/get, "living" → liv/live
function inflectionCandidates(token: string): string[] {
  const candidates = [token]
  for (const suffix of [SUFFIX_ING, SUFFIX_ED]) {
    if (!token.endsWith(suffix)) continue
    const stem = token.slice(0, -suffix.length)
    candidates.push(stem, `${stem}e`, withoutDoubledEnding(stem))
  }
  if (token.endsWith(SUFFIX_IED)) candidates.push(`${token.slice(0, -SUFFIX_IED.length)}y`)
  if (token.endsWith(SUFFIX_IES)) candidates.push(`${token.slice(0, -SUFFIX_IES.length)}y`)
  if (token.endsWith(SUFFIX_ES)) candidates.push(token.slice(0, -SUFFIX_ES.length))
  if (token.endsWith(SUFFIX_S)) candidates.push(token.slice(0, -SUFFIX_S.length))
  return candidates
}

function lemmatizeVerb(token: string): string | null {
  const candidates = [IRREGULAR_VERB_FORMS.get(token) ?? token, ...inflectionCandidates(token)]
  return candidates.find(candidate => BASE_VERBS.has(candidate)) ?? null
}

/** Returns the base form of the verb that starts a multi-word expression ("had a laugh" → have), or null. */
export function extractBaseVerb(word: string): string | null {
  const tokens = tokenizeExpression(word)
  return isVerbExpressionCandidate(tokens) ? lemmatizeVerb(tokens[0]) : null
}

/**
 * Returns the distinct meaningful words of a multi-word expression: the leading verb in its base form
 * ("got over it" → get, over), then the other words; articles, pronouns and object slots are left out.
 */
export function extractKeywords(word: string): string[] {
  const tokens = tokenizeExpression(word)
  if (tokens.length < MIN_EXPRESSION_TOKENS) return []
  const [head, ...tail] = tokens
  const leadingWord = extractBaseVerb(word) ?? head
  const keywords = [leadingWord, ...tail].filter(token => !KEYWORD_STOP_WORDS.has(token) && !PLACEHOLDERS.has(token))
  return [...new Set(keywords)]
}

/** Returns whether the expression is a phrasal verb: a verb followed only by particles and object slots. */
export function detectPhrasalVerb(word: string): PhrasalVerbVerdict {
  const tokens = tokenizeExpression(word)
  if (!isVerbExpressionCandidate(tokens)) return 'no'
  const [head, ...tail] = tokens
  if (NON_VERB_HEADS.has(head) || PARTICLES.has(head) || PLACEHOLDERS.has(head)) return 'no'
  const complements = tail.filter(token => !PLACEHOLDERS.has(token))
  if (complements.length === 0 || !complements.every(token => PARTICLES.has(token))) return 'no'
  return lemmatizeVerb(head) ? 'yes' : 'ambiguous'
}

/** Returns the register label the learner wrote in brackets in the translation, or null if none or both. */
export function detectRegisterMarker(definition: string): RegisterMarker | null {
  const bracketedWords = [...definition.toLowerCase().matchAll(BRACKETED_CONTENT)]
    .flatMap(match => match[1].split(NON_LETTER_RUN))
  const hasMarker = (markers: readonly string[]): boolean =>
    bracketedWords.some(word => markers.some(marker => word.startsWith(marker)))
  const isFormal = hasMarker(FORMAL_MARKERS)
  const isInformal = hasMarker(INFORMAL_MARKERS)
  if (isFormal === isInformal) return null
  return isFormal ? 'formal' : 'informal'
}

/**
 * Returns the categories from the rules completed by AI. The rules win where they are sure: a phrasal-verb
 * shape and a register label in the translation. AI cannot make a single word an idiom.
 */
export function categorizeWithAi(word: string, definition: string, verdict: AiCategoryVerdict): WordCategory[] {
  const categories: WordCategory[] = []
  const phrasalVerdict = detectPhrasalVerb(word)
  const isPhrasalVerb = phrasalVerdict === 'yes' || (phrasalVerdict === 'ambiguous' && verdict.isPhrasalVerb)
  const isMultiWord = tokenizeExpression(word).length >= MIN_EXPRESSION_TOKENS
  if (isPhrasalVerb) categories.push('Phrasal Verbs')
  else if (isMultiWord && verdict.isIdiomOrExpression) categories.push('Idioms & Expressions')
  const register = detectRegisterMarker(definition) ?? (verdict.register === NEUTRAL_REGISTER ? null : verdict.register)
  if (register) categories.push(REGISTER_CATEGORIES[register])
  return normalizeCategories(categories)
}

/**
 * Returns the categories the rules decide on their own: Phrasal Verbs and a register label from the
 * translation. Idioms and an unlabelled register are left to AI, so the result may be just [General].
 */
export function categorizeByRules(word: string, definition: string): WordCategory[] {
  return categorizeWithAi(word, definition, NO_AI_VERDICT)
}
