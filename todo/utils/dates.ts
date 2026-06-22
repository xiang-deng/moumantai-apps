/**
 * Shared date helpers for todo resolvers.
 *
 * All date math is in UTC because tasks store `due_date` as a bare
 * `YYYY-MM-DD` string (ISO date, no timezone). Parsing in local time would
 * shift "today" by a day on watches and tests at certain hours.
 */

const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June',
                    'July', 'August', 'September', 'October', 'November', 'December'] as const
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                     'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

function parseIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d!))
}

export function getTodayUtc(): string {
  return new Date().toISOString().slice(0, 10)
}

export function addDaysIso(iso: string, n: number): string {
  const d = parseIso(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** "Apr 18" — short month + day, used in row supporting text. */
export function formatMonthDay(iso: string): string {
  const d = parseIso(iso)
  return `${MONTH_SHORT[d.getUTCMonth()]} ${d.getUTCDate()}`
}

/** "Tuesday, April 20" — used in the Today face headline. */
export function formatWeekdayLong(iso: string): string {
  const d = parseIso(iso)
  return `${WEEKDAY_LONG[d.getUTCDay()]}, ${MONTH_LONG[d.getUTCMonth()]} ${d.getUTCDate()}`
}

/**
 * "Today" / "Tomorrow" / "Wed, Apr 22" — used as the day section header in
 * Upcoming and as supporting text on watch rows.
 */
export function dayLabel(iso: string, today: string, tomorrow: string): string {
  if (iso === today) return 'Today'
  if (iso === tomorrow) return 'Tomorrow'
  const d = parseIso(iso)
  return `${WEEKDAY_SHORT[d.getUTCDay()]}, ${MONTH_SHORT[d.getUTCMonth()]} ${d.getUTCDate()}`
}

/** "Apr 20 – Apr 26" — used in the Upcoming header for the visible window. */
export function weekRangeLabel(startIso: string, endIso: string): string {
  return `${formatMonthDay(startIso)} – ${formatMonthDay(endIso)}`
}
