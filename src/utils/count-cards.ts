/** Returns a card count with its noun, e.g. "1 card" or "5 cards". */
export function countCards(count: number): string {
  return `${count} card${count === 1 ? '' : 's'}`
}
