import type { FaceResolve } from '@moumantai/app'
import { desc, sql } from 'drizzle-orm'
import { meals, goals } from '../../schema.ts'

export const resolve: FaceResolve = (ctx) => {
  const db = ctx.db
  const today = new Date().toISOString().slice(0, 10)

  const agg = db
    .select({ total: sql<number>`coalesce(sum(${meals.calories}), 0)` })
    .from(meals)
    .where(sql`substr(${meals.eaten_at}, 1, 10) = ${today}`)
    .get()

  const goalRow = db.select().from(goals).orderBy(desc(goals.createdAt)).limit(1).get()
  const goalCals = goalRow?.calories_per_day ?? 0
  const total = Number(agg?.total ?? 0)
  const hasGoal = goalCals > 0
  const pct = hasGoal ? Math.min(100, Math.round((total / goalCals) * 100)) : 0

  return {
    goal: {
      calories_per_day: goalCals,
      set_at: goalRow?.createdAt ?? null,
      display: hasGoal ? `${goalCals} kcal / day` : 'Not set',
      has_goal: hasGoal,
    },
    today_status: {
      total_calories: total,
      total_display: String(total),
      subtitle: hasGoal ? `of ${goalCals} today` : 'set a daily goal to track progress',
      percent_of_goal: pct,
    },
  }
}
