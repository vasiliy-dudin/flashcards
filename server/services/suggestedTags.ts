import { isCategoryLikeTag } from '../../shared/categories.js'
import { MAX_SUGGESTED_TAGS } from './classify-prompt.js'

const WHITESPACE_RUN = /\s+/g
const TAG_WORD_JOINER = '-'

// New tags follow the existing style: "conflict and warfare" → "Conflict-and-warfare"
function toTagStyle(tag: string): string {
  const joined = tag.trim().replace(WHITESPACE_RUN, TAG_WORD_JOINER)
  return joined.charAt(0).toUpperCase() + joined.slice(1)
}

/**
 * Returns the card's own tags followed by at most MAX_SUGGESTED_TAGS new AI suggestions.
 * A suggestion that matches a known tag takes its spelling; category-like and repeated tags are dropped.
 */
export function mergeSuggestedTags(
  currentTags: readonly string[],
  suggestedTags: readonly string[],
  knownTags: readonly string[],
): string[] {
  const knownByKey = new Map(knownTags.map(tag => [tag.toLowerCase(), tag]))
  const takenKeys = new Set(currentTags.map(tag => tag.toLowerCase()))
  const added: string[] = []
  for (const suggestion of suggestedTags) {
    if (added.length === MAX_SUGGESTED_TAGS) break
    const styled = toTagStyle(suggestion)
    const key = styled.toLowerCase()
    if (styled.length === 0 || takenKeys.has(key) || isCategoryLikeTag(styled)) continue
    takenKeys.add(key)
    added.push(knownByKey.get(key) ?? styled)
  }
  return [...currentTags, ...added]
}
