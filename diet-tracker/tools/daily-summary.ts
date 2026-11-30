import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { desc, sql } from 'drizzle-orm'
import { meals, goals } from '../schema.ts'

export default defineTool({
  name: 'daily_summary',
  description: "Today's total calories, meal count, and percent toward the current daily goal.",
  input: z.object({}),
  execute: async (ctx) => {
    const today = new Date().toISOString().slice(0, 10) // YYYY-MM-DD, UTC
    const row = ctx.db
      .select({
        total: sql<number>`coalesce(sum(${meals.calories}), 0)`,
        count: sql<number>`count(*)`,
      })
      .from(meals)
      .where(sql`substr(${meals.eaten_at}, 1, 10) = ${today}`)
      .get()

    const goalRow = ctx.db.select().from(goals).orderBy(desc(goals.createdAt)).limit(1).get()
    const goalCals = goalRow?.calories_per_day ?? 0

    const total = Number(row?.total ?? 0)
    const pct = goalCals > 0 ? Math.min(100, Math.round((total / goalCals) * 100)) : 0

    return {
      result: {
        date: today,
        total_calories: total,
        meal_count: Number(row?.count ?? 0),
        goal_calories: goalCals,
        percent_of_goal: pct,
      },
    }
  },
})
