import { defineTool } from 'moumantai'
import { goals } from '../schema.js'

export default defineTool({
  name: 'set_daily_goal',
  description: 'Set or change the daily calorie goal (kcal/day).',
  parameters: {
    calories_per_day: { type: 'number', required: true, description: 'Target kcal for a full day' },
  },
  execute: async ({ params, db }) => {
    const cals = params.calories_per_day as number
    if (!Number.isFinite(cals) || cals <= 0) {
      return { result: null, error: 'calories_per_day must be a positive number' }
    }
    db.insert(goals).values({ calories_per_day: cals }).run()
    return { result: { success: true, calories_per_day: cals } }
  },
})
