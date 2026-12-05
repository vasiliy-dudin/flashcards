export const REGISTERS = ['formal', 'informal', 'neutral'] as const
export type Register = typeof REGISTERS[number]

/** Upper limit on new tags the model may suggest for one card; the service enforces it too. */
export const MAX_SUGGESTED_TAGS = 2

export interface ClassifyItem {
  /** Position in the batch; the model echoes it back, so card ids never pass through the model */
  index: number
  word: string
  /** The learner's own translation: it says which sense of the word is being learnt */
  definition: string
  currentTags: string[]
}

export interface ClassifyResultItem {
  index: number
  isPhrasalVerb: boolean
  isIdiomOrExpression: boolean
  register: Register
  /** Tags to add; never meant to include tags the card already has */
  tags: string[]
}

export const CLASSIFY_RESPONSE_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      index: { type: 'integer' },
      isPhrasalVerb: { type: 'boolean' },
      isIdiomOrExpression: { type: 'boolean' },
      register: { type: 'string', enum: [...REGISTERS] },
      tags: { type: 'array', items: { type: 'string' } },
    },
    required: ['index', 'isPhrasalVerb', 'isIdiomOrExpression', 'register', 'tags'],
  },
}

const CLASSIFICATION_RULES =
  `For each item decide, judging by the learner's translation (it may be in Russian and shows which sense is learnt):\n` +
  `- "isPhrasalVerb": a verb plus one or more particles that together form a phrasal verb ("rifle through", "put up with"). ` +
  `False for adjective or adverb phrases ("hard up", "deep down") and for verb + noun phrases ("get a life").\n` +
  `- "isIdiomOrExpression": a fixed multi-word idiom or set expression ("out of the blue", "make ends meet", "at times", "let alone"). ` +
  `False for single words, compound nouns ("interest rate", "lump sum") and free word combinations whose meaning is the sum of the words.\n` +
  `- "register": "formal", "informal" (includes slang and colloquial) or "neutral", for the translated sense.`

const TAGGING_RULES =
  `- "tags": topic tags for what the word is about (for example People, Money, Health), never its word type, grammar or register ` +
  `(no "Idiom", "Phrasal-verb", "Formal"). Tag only a clear topic the word belongs to; ` +
  `most concrete words and many expressions have one (for example cooking, weather, emotions). ` +
  `Use an existing tag when it fits the word well, preferring the most specific one; never pick a loosely related existing tag. ` +
  `If the word has a clear topic and no existing tag fits it well, create a precise new tag, written like the existing tags ` +
  `(English, Title-Case, words joined with "-", e.g. "Conflict-and-warfare"). ` +
  `If the word has no clear topic (abstract, general or linking words such as "as a matter of fact", "obvious"), return an empty array: ` +
  `no tag is better than a wrong one. Return at most ${MAX_SUGGESTED_TAGS} tags, usually 1. ` +
  `If "currentTags" is not empty, add tags only for a clearly different useful topic. Never repeat a tag from "currentTags".`

/** Returns the prompt asking the model to classify a batch of cards and suggest topic tags. */
export function buildClassifyPrompt(items: readonly ClassifyItem[], tagVocabulary: readonly string[]): string {
  const itemLines = items
    .map(item => `${item.index}. ${JSON.stringify({ word: item.word, translation: item.definition, currentTags: item.currentTags })}`)
    .join('\n')
  const existingTags = tagVocabulary.length > 0 ? tagVocabulary.join(', ') : '(none yet)'
  return (
    `You classify English vocabulary cards of a language learner.\n\n` +
    `${CLASSIFICATION_RULES}\n${TAGGING_RULES}\n\n` +
    `Existing tags: ${existingTags}\n\n` +
    `Items:\n${itemLines}\n\n` +
    `Return a JSON array with exactly one entry per item, each with the item's "index" exactly as given.`
  )
}

function isClassifyResultItem(value: unknown): value is ClassifyResultItem {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    Number.isInteger(item.index) &&
    typeof item.isPhrasalVerb === 'boolean' &&
    typeof item.isIdiomOrExpression === 'boolean' &&
    (REGISTERS as readonly unknown[]).includes(item.register) &&
    Array.isArray(item.tags) &&
    item.tags.every(tag => typeof tag === 'string')
  )
}

/** Returns true when the parsed model output is an array of well-formed classification results. */
export function isClassifyResponse(value: unknown): value is ClassifyResultItem[] {
  return Array.isArray(value) && value.every(isClassifyResultItem)
}
