import type { FaceResolve } from '@moumantai/app'
import { desc, sql } from 'drizzle-orm'
import { meals, goals } from '../../schema.ts'

function titleCase(value: string): string {
  const s = value.trim()
  return s ? s[0]!.toUpperCase() + s.slice(1) : 'Meal'
}

export const resolve: FaceResolve = (ctx) => {
  const db = ctx.db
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
  const mealCount = Number(agg?.count ?? 0)
  const hasGoal = goalCals > 0

  // Without a goal, render an empty ring track (0%) with "no goal set" sublabel.
  const pct = hasGoal ? Math.min(100, Math.round((total / goalCals) * 100)) : 0

  const meals_display = todayMeals.map(m => ({
    id: m.id,
    name: m.name,
    meal_type: m.meal_type,
    meal_type_display: titleCase(m.meal_type),
    eaten_at: m.eaten_at,
    calories: m.calories,
    calories_display: `${m.calories} kcal`,
  }))

  const countText = mealCount === 1 ? '1 meal' : `${mealCount} meals`
  let summaryLine = `${countText} logged today`
  if (hasGoal) {
    const diff = goalCals - total
    summaryLine =
      diff >= 0
        ? `${countText} · ${diff} kcal remaining`
        : `${countText} · ${Math.abs(diff)} kcal over goal`
  }

  // Status pills: "Under goal" / "no goal" render no pill (quiet ring is the signal).
  // Thresholds: ≥70% = on-track, ≥100% = over.
  const status = {
    show_over: hasGoal && total >= goalCals,
    show_on: hasGoal && pct >= 70 && total < goalCals,
  }

  return {
    day: {
      date: today,
      total_calories: total,
      total_display: `${total} kcal`,
      goal_subtitle: hasGoal ? `of ${goalCals} kcal` : 'no goal set',
      meal_count: mealCount,
      summary_line: summaryLine,
      goal_calories: goalCals,
      percent_of_goal: pct,
      has_goal: hasGoal,
      is_empty: todayMeals.length === 0,
    },
    meals: meals_display,
    status,
  }
}
