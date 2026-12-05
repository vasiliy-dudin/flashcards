/** Separates the levels of a hierarchical tag, e.g. "grammar/tense/past" */
export const TAG_HIERARCHY_SEPARATOR = '/'

/** Returns true when the tag is the root tag itself or nested under it ("Phrasal-verb/Get" under "Phrasal-verb"). */
export function isTagInTree(tag: string, root: string): boolean {
  return tag === root || tag.startsWith(root + TAG_HIERARCHY_SEPARATOR)
}
