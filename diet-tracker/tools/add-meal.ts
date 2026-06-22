import { defineTool } from 'moumantai'
import { meals } from '../schema.js'

const VALID_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const

export default defineTool({
  name: 'add_meal',
  description: 'Log a meal with name, calorie count, and meal type.',
  parameters: {
    name: { type: 'string', required: true, description: 'Display name of the meal' },
    calories: { type: 'number', required: true, description: 'Calories (kcal)' },
    meal_type: { type: 'string', required: true, description: "One of 'breakfast', 'lunch', 'dinner', 'snack'" },
    eaten_at: { type: 'string', description: 'Optional ISO timestamp; defaults to now' },
  },
  execute: async ({ params, db }) => {
    const mealType = params.meal_type as string
    if (!VALID_TYPES.includes(mealType as typeof VALID_TYPES[number])) {
      return { result: null, error: `meal_type must be one of ${VALID_TYPES.join('|')}, got "${mealType}"` }
    }
    const calories = params.calories as number
    if (!Number.isFinite(calories) || calories < 0) {
      return { result: null, error: 'calories must be a non-negative number' }
    }

    const eatenAt = params.eaten_at as string | undefined

    const rows = db.insert(meals).values({
      name: params.name as string,
      calories,
      meal_type: mealType,
      ...(eatenAt ? { eaten_at: eatenAt } : {}),
    }).returning().all()
    return { result: { success: true, id: rows[0]!.id } }
  },
})
