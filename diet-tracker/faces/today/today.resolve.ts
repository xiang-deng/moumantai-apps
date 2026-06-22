import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { desc, sql } from 'drizzle-orm'
import { meals, goals } from '../../schema.js'

export function resolve({ db }: { db: BetterSQLite3Database }): Record<string, unknown> {
  const today = new Date().toISOString().slice(0, 10) // 'YYYY-MM-DD' UTC

  const agg = db
    .select({
      total: sql<number>`coalesce(sum(${meals.calories}), 0)`,
      count: sql<number>`count(*)`,
    })
    .from(meals)
    .where(sql`substr(${meals.eaten_at}, 1, 10) = ${today}`)
    .get()

  const todayMeals = db
    .select()
    .from(meals)
    .where(sql`substr(${meals.eaten_at}, 1, 10) = ${today}`)
    .orderBy(desc(meals.eaten_at))
    .all()

  const goalRow = db.select().from(goals).orderBy(desc(goals.createdAt)).limit(1).get()
  const goalCals = goalRow?.calories_per_day ?? 0
  const total = Number(agg?.total ?? 0)
  const hasGoal = goalCals > 0

  // Without a goal, return 100% so the ring renders as a full circle;
  // the "no goal set" sublabel clarifies the meaning.
  const pct = hasGoal ? Math.min(100, Math.round((total / goalCals) * 100)) : 100

  const meals_display = todayMeals.map(m => ({
    id: m.id,
    name: m.name,
    meal_type: m.meal_type,
    eaten_at: m.eaten_at,
    calories: m.calories,
    calories_display: `${m.calories} kcal`,
  }))

  // Status pills: "Under goal" / "no goal" render no pill (quiet ring is the signal).
  // Thresholds: ≥70% = on-track, ≥100% = over.
  const status = {
    show_over: hasGoal && pct >= 100,
    show_on: hasGoal && pct >= 70 && pct < 100,
  }

  return {
    day: {
      date: today,
      total_calories: total,
      total_display: String(total),
      goal_subtitle: hasGoal ? `of ${goalCals} kcal` : 'no goal set',
      meal_count: Number(agg?.count ?? 0),
      goal_calories: goalCals,
      percent_of_goal: pct,
      has_goal: hasGoal,
    },
    meals: meals_display,
    status,
  }
}
