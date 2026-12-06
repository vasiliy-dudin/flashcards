// Older AI entries were requested as numbered phrases ("1. Have a friendly relationship"),
// while the meanings are shown in an ordered list that numbers them itself
const LEADING_LIST_NUMBER = /^\s*\d+[.)]\s+/

/** Returns the meaning without a leading list number such as "1." or "2)". */
export function formatMeaning(meaning: string): string {
  return meaning.replace(LEADING_LIST_NUMBER, '')
}
