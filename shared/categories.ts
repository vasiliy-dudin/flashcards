export const WORD_CATEGORIES = [
  'General',
  'Idioms & Expressions',
  'Phrasal Verbs',
  'Formal',
  'Informal',
] as const

export type WordCategory = typeof WORD_CATEGORIES[number]

/** Set only when no other category applies. */
export const DEFAULT_CATEGORY: WordCategory = 'General'

/** Returns true when the value is one of WORD_CATEGORIES. */
export function isWordCategory(value: unknown): value is WordCategory {
  return typeof value === 'string' && (WORD_CATEGORIES as readonly string[]).includes(value)
}

/**
 * Keeps known categories in WORD_CATEGORIES order without duplicates.
 * Returns [General] when nothing is left; drops General when another category is present.
 */
export function normalizeCategories(values: readonly unknown[]): WordCategory[] {
  const known = WORD_CATEGORIES.filter(category => values.includes(category))
  const specific = known.filter(category => category !== DEFAULT_CATEGORY)
  return specific.length > 0 ? specific : [DEFAULT_CATEGORY]
}

/** Returns the categories after one is ticked or unticked: General excludes the rest, and none left means General. */
export function toggleCategory(current: readonly WordCategory[], category: WordCategory, checked: boolean): WordCategory[] {
  if (checked && category === DEFAULT_CATEGORY) return [DEFAULT_CATEGORY]
  const next = checked ? [...current, category] : current.filter(existing => existing !== category)
  return normalizeCategories(next)
}

// Tags that name a category rather than a topic ("Idiom", "Phrasal-verb/Get", "formal"), compared letters-only
const CATEGORY_LIKE_TAG_ROOTS: ReadonlySet<string> = new Set([
  'idiom', 'idioms', 'expression', 'expressions', 'idiomsexpressions', 'idiomsandexpressions',
  'phrasalverb', 'phrasalverbs', 'formal', 'informal', 'slang',
])
const TAG_HIERARCHY_SEPARATOR = '/'
const NON_LATIN_LETTER = /[^a-z]/g

/** Returns true when the tag, or the top of its hierarchy, names a word category instead of a topic. */
export function isCategoryLikeTag(tag: string): boolean {
  const root = tag.split(TAG_HIERARCHY_SEPARATOR)[0].toLowerCase().replace(NON_LATIN_LETTER, '')
  return CATEGORY_LIKE_TAG_ROOTS.has(root)
}
