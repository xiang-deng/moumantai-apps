import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { eq } from 'drizzle-orm'
import { meals } from '../schema.ts'

export default defineTool({
  name: 'delete_meal',
  description: 'Remove a meal by its id.',
  input: z.object({
    id: z.string().describe('The meal row id (UUID)'),
  }),
  execute: async (ctx, args) => {
    const existing = ctx.db.select().from(meals).where(eq(meals.id, args.id)).get()
    if (!existing) {
      return { result: null, error: `Meal "${args.id}" not found` }
    }
    ctx.db.delete(meals).where(eq(meals.id, args.id)).run()
    return { result: { success: true, deleted: args.id } }
  },
})
