import type { AppDefinition } from 'moumantai'
import { manifest } from './manifest.js'
import * as schema from './schema.js'
import { resolve } from 'path'
import { fileURLToPath } from 'url'

import addMeal from './tools/add-meal.js'
import queryMeals from './tools/query-meals.js'
import deleteMeal from './tools/delete-meal.js'
import dailySummary from './tools/daily-summary.js'
import setDailyGoal from './tools/set-daily-goal.js'
import getGoal from './tools/get-goal.js'

// Register ONLY the compact face from each face subdir.
// The framework's supplemental scan auto-loads .expanded.ts siblings.
// Importing them here would let last-wins registration overwrite the compact
// variant, giving watches the phone UI.
import todayFace from './faces/today/today.compact.js'
import historyFace from './faces/history/history.compact.js'
import goalsFace from './faces/goals/goals.compact.js'

const __dirname = fileURLToPath(new URL('.', import.meta.url))

export function createDietTrackerDef(): AppDefinition {
  return {
    manifest,
    schema,
    migrationsFolder: resolve(__dirname, 'drizzle'),
    tools: [addMeal, queryMeals, deleteMeal, dailySummary, setDailyGoal, getGoal],
    faces: [todayFace, historyFace, goalsFace],
    skill:
      'You manage diet tracking. Users log meals (name, calories, meal_type: breakfast|lunch|dinner|snack) ' +
      'and set a daily calorie goal. Call add_meal to record, query_meals to list (supports meal_type + days_back filters), ' +
      'delete_meal to remove, daily_summary for today\'s total and progress toward the goal, ' +
      'set_daily_goal to change the target, and get_goal to read it. ' +
      'Estimate calories for common foods when the user does not provide a number.',
  }
}
