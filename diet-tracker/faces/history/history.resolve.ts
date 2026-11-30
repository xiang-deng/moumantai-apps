import type { FaceResolve } from '@moumantai/app'
import { desc, sql } from 'drizzle-orm'
import { meals, goals } from '../../schema.ts'

const DAYS = 7
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function formatDayLabel(d: Date, offset: number): string {
  if (offset === 0) return 'Today'
  if (offset === 1) return 'Yesterday'
  return `${WEEKDAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`
}

export const resolve: FaceResolve = (ctx) => {
  const db = ctx.db
  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)
  const start = new Date(today)
  start.setUTCDate(start.getUTCDate() - (DAYS - 1))

  const goalRow = db.select().from(goals).orderBy(desc(goals.createdAt)).limit(1).get()
  const goalCals = goalRow?.calories_per_day ?? 0

  // One aggregate row per day in the window.
  const startIso = isoDate(start)
  const rows = db
    .select({
      day: sql<string>`substr(${meals.eaten_at}, 1, 10)`,
      total: sql<number>`coalesce(sum(${meals.calories}), 0)`,
      count: sql<number>`count(*)`,
    })
    .from(meals)
    .where(sql`substr(${meals.eaten_at}, 1, 10) >= ${startIso}`)
    .groupBy(sql`substr(${meals.eaten_at}, 1, 10)`)
    .all()

  const byDay = new Map<string, { total: number; count: number }>()
  for (const r of rows) {
    byDay.set(r.day, { total: Number(r.total), count: Number(r.count) })
  }

  // Always produce exactly 7 entries, newest first, including empty days.
  const days: Array<{
    date: string
    date_label: string
    total_calories: number
    total_display: string
    meal_count: number
    hit_goal: boolean
    percent_of_goal: number
    status_icon: string
  }> = []
  let loggedDays = 0
  let loggedTotal = 0
  for (let i = 0; i < DAYS; i++) {
    const d = new Date(today)
    d.setUTCDate(today.getUTCDate() - i)
    const key = isoDate(d)
    const agg = byDay.get(key) ?? { total: 0, count: 0 }
    if (agg.total > 0) {
      loggedDays += 1
      loggedTotal += agg.total
    }
    const pct = goalCals > 0 ? Math.min(100, Math.round((agg.total / goalCals) * 100)) : 0
    // Staying within a daily calorie cap (and logging > 0) counts as hitting the goal.
    const hit = goalCals > 0 && agg.total > 0 && agg.total <= goalCals
    const over = goalCals > 0 && agg.total > goalCals
    const status_icon = hit
      ? 'check_circle'
      : over
        ? 'warning'
        : 'radio_button_unchecked'
    const mealSuffix = agg.count > 0 ? ` · ${agg.count === 1 ? '1 meal' : `${agg.count} meals`}` : ''
    days.push({
      date: key,
      date_label: formatDayLabel(d, i),
      total_calories: agg.total,
      total_display: agg.total > 0 ? `${agg.total} kcal${mealSuffix}` : 'Nothing logged',
      meal_count: agg.count,
      hit_goal: hit,
      percent_of_goal: pct,
      status_icon,
    })
  }

  const avg = loggedDays > 0 ? Math.round(loggedTotal / loggedDays) : 0
  const avg_display =
    loggedDays > 0
      ? `${avg} kcal / day avg (${loggedDays} of 7 days logged)`
      : 'No meals logged in the last 7 days'

  return {
    days,
    range: { start: isoDate(start), end: isoDate(today), days: DAYS, avg_display },
  }
}
