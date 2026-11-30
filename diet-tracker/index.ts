/**
 * Diet Tracker plugin app — meals, calories and a daily goal.
 *
 * Each face is registered twice, once per size class: a v2 artifact is one
 * bundle, so a size variant is a second `faces` entry with the same `id` and
 * a `kind`, not a sibling file the host discovers on disk.
 */
import { defineApp } from '@moumantai/app'
import * as schema from './schema.ts'

import addMeal from './tools/add-meal.ts'
import queryMeals from './tools/query-meals.ts'
import deleteMeal from './tools/delete-meal.ts'
import dailySummary from './tools/daily-summary.ts'
import setDailyGoal from './tools/set-daily-goal.ts'
import getGoal from './tools/get-goal.ts'

import todayCompact from './faces/today/today.compact.ts'
import todayExpanded from './faces/today/today.expanded.ts'
import historyCompact from './faces/history/history.compact.ts'
import historyExpanded from './faces/history/history.expanded.ts'
import goalsCompact from './faces/goals/goals.compact.ts'
import goalsExpanded from './faces/goals/goals.expanded.ts'

export default defineApp({
  schema,
  tools: [addMeal, queryMeals, deleteMeal, dailySummary, setDailyGoal, getGoal],
  faces: [
    todayCompact, todayExpanded,
    historyCompact, historyExpanded,
    goalsCompact, goalsExpanded,
  ],
  skill:
    'You manage diet tracking. Users log meals (name, calories, meal_type: breakfast|lunch|dinner|snack) ' +
    'and set a daily calorie goal. Call add_meal to record, query_meals to list (supports meal_type + days_back filters), ' +
    'delete_meal to remove, daily_summary for today\'s total and progress toward the goal, ' +
    'set_daily_goal to change the target, and get_goal to read it. ' +
    'Estimate calories for common foods when the user does not provide a number.',
})
