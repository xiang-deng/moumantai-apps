import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { desc } from 'drizzle-orm'
import { goals } from '../schema.ts'

export default defineTool({
  name: 'get_goal',
  description: 'Return the current daily calorie goal, or null if none has been set.',
  input: z.object({}),
  execute: async (ctx) => {
    const row = ctx.db.select().from(goals).orderBy(desc(goals.createdAt)).limit(1).get()
    if (!row) return { result: null }
    return { result: { calories_per_day: row.calories_per_day, set_at: row.createdAt } }
  },
})
