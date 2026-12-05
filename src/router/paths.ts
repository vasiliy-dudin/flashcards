import type { WordCategory } from '../../shared/categories'

export const CATEGORY_ROUTE_PREFIX = '/category/'
export const TAG_ROUTE_PREFIX = '/tag/'
export const UNTAGGED_PATH = '/untagged'

export const VERB_QUERY_KEY = 'verb'

/** Returns the path of a tag's card list; a nested tag keeps its "/" encoded. */
export function tagPath(tag: string): string {
  return `${TAG_ROUTE_PREFIX}${encodeURIComponent(tag)}`
}

/** Returns the path of a category's card list. */
export function categoryPath(category: WordCategory): string {
  return `${CATEGORY_ROUTE_PREFIX}${encodeURIComponent(category)}`
}

/** Returns the path of a category's card list filtered to expressions that start with the verb. */
export function categoryVerbPath(category: WordCategory, verb: string): string {
  return `${categoryPath(category)}?${VERB_QUERY_KEY}=${encodeURIComponent(verb)}`
}
