import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { desc, eq, gte } from 'drizzle-orm'
import { meals } from '../schema.ts'

export default defineTool({
  name: 'query_meals',
  description: 'List meals, newest first. Optionally filter by meal type or restrict to the last N days.',
  input: z.object({
    meal_type: z.enum(['breakfast', 'lunch', 'dinner', 'snack']).optional()
      .describe("'breakfast'|'lunch'|'dinner'|'snack' — optional filter"),
    days_back: z.number().positive().optional()
      .describe('Limit to meals eaten within the last N days (e.g. 7)'),
    limit: z.number().int().positive().optional().describe('Max rows to return (default 50)'),
  }),
  execute: async (ctx, args) => {
    const limit = args.limit ?? 50

    let q = ctx.db.select().from(meals).orderBy(desc(meals.eaten_at)).$dynamic()

    if (args.meal_type) {
      q = q.where(eq(meals.meal_type, args.meal_type))
    }
    if (args.days_back != null) {
      const cutoff = new Date(Date.now() - args.days_back * 24 * 60 * 60 * 1000).toISOString()
      q = q.where(gte(meals.eaten_at, cutoff))
    }

    return { result: q.limit(limit).all() }
  },
})
