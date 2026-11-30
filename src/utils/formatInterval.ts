const MS_PER_MINUTE = 60_000
const MINUTES_PER_HOUR = 60
const HOURS_PER_DAY = 24
const DAYS_PER_MONTH = 30
const DAYS_PER_YEAR = 365
const MONTHS_PER_YEAR = 12

/** Formats a duration compactly, Anki-style: "1m", "10m", "5h", "3d", "2mo", "1.2y". */
export function formatInterval(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / MS_PER_MINUTE))
  if (minutes < MINUTES_PER_HOUR) return `${minutes}m`
  const hours = Math.round(minutes / MINUTES_PER_HOUR)
  if (hours < HOURS_PER_DAY) return `${hours}h`
  const days = Math.round(hours / HOURS_PER_DAY)
  if (days < DAYS_PER_MONTH) return `${days}d`
  if (days < DAYS_PER_YEAR) return `${Math.min(MONTHS_PER_YEAR - 1, Math.round(days / DAYS_PER_MONTH))}mo`
  return `${Number((days / DAYS_PER_YEAR).toFixed(1))}y`
}
