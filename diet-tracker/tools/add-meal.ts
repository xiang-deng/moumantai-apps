import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { meals } from '../schema.ts'

export default defineTool({
  name: 'add_meal',
  description: 'Log a meal with name, calorie count, and meal type.',
  invocation: { model: true, ui: 'direct' },
  input: z.object({
    name: z.string().trim().min(1).describe('Display name of the meal'),
    calories: z.number().nonnegative().describe('Calories (kcal)'),
    meal_type: z.enum(['breakfast', 'lunch', 'dinner', 'snack'])
      .describe("One of 'breakfast', 'lunch', 'dinner', 'snack'"),
    eaten_at: z.string().optional().describe('Optional ISO timestamp; defaults to now'),
  }),
  execute: async (ctx, args) => {
    const rows = ctx.db.insert(meals).values({
      name: args.name,
      calories: args.calories,
      meal_type: args.meal_type,
      ...(args.eaten_at ? { eaten_at: args.eaten_at } : {}),
    }).returning().all()
    return { result: { success: true, id: rows[0]!.id } }
  },
})
