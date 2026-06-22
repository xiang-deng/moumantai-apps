import { defineTool } from 'moumantai'
import { desc, eq, gte } from 'drizzle-orm'
import { meals } from '../schema.js'

export default defineTool({
  name: 'query_meals',
  description: 'List meals, newest first. Optionally filter by meal type or restrict to the last N days.',
  parameters: {
    meal_type: { type: 'string', description: "'breakfast'|'lunch'|'dinner'|'snack' — optional filter" },
    days_back: { type: 'number', description: 'Limit to meals eaten within the last N days (e.g. 7)' },
    limit: { type: 'number', description: 'Max rows to return (default 50)' },
  },
  execute: async ({ params, db }) => {
    const limit = (params.limit as number | undefined) ?? 50

    let q = db.select().from(meals).orderBy(desc(meals.eaten_at)).$dynamic()

    if (params.meal_type) {
      q = q.where(eq(meals.meal_type, params.meal_type as string))
    }
    if (params.days_back != null) {
      const days = params.days_back as number
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
      q = q.where(gte(meals.eaten_at, cutoff))
    }

    return { result: q.limit(limit).all() }
  },
})
