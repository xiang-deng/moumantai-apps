import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { goals } from '../schema.ts'

export default defineTool({
  name: 'set_daily_goal',
  description: 'Set or change the daily calorie goal (kcal/day).',
  invocation: { model: true, ui: 'direct' },
  input: z.object({
    calories_per_day: z.number().positive().describe('Target kcal for a full day'),
  }),
  execute: async (ctx, args) => {
    ctx.db.insert(goals).values({ calories_per_day: args.calories_per_day }).run()
    return { result: { success: true, calories_per_day: args.calories_per_day } }
  },
})
