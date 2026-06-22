import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { desc, sql } from 'drizzle-orm'
import { meals, goals } from '../../schema.js'

const DAYS = 7

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}

export function resolve({ db }: { db: BetterSQLite3Database }): Record<string, unknown> {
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
  const days: Array<{ date: string; total_calories: number; total_display: string; meal_count: number; hit_goal: boolean; percent_of_goal: number; status_icon: string }> = []
  for (let i = 0; i < DAYS; i++) {
    const d = new Date(today)
    d.setUTCDate(today.getUTCDate() - i)
    const key = isoDate(d)
    const agg = byDay.get(key) ?? { total: 0, count: 0 }
    const pct = goalCals > 0 ? Math.min(100, Math.round((agg.total / goalCals) * 100)) : 0
    const hit = goalCals > 0 && agg.total >= goalCals
    days.push({
      date: key,
      total_calories: agg.total,
      total_display: agg.total > 0 ? `${agg.total} kcal` : '—',
      meal_count: agg.count,
      hit_goal: hit,
      percent_of_goal: pct,
      status_icon: hit ? 'check_circle' : 'radio_button_unchecked',
    })
  }

  return {
    days,
    range: { start: isoDate(start), end: isoDate(today), days: DAYS },
  }
}
