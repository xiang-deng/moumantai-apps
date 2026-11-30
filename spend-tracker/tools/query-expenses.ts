import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { desc, eq } from 'drizzle-orm'
import { expenses } from '../schema.ts'

export default defineTool({
  name: 'query_expenses',
  description: 'List expenses, optionally filtered by category',
  input: z.object({
    category: z.string().optional().describe('Filter by category name'),
    limit: z.number().optional().describe('Max results to return'),
  }),
  execute: async (ctx, args) => {
    let query = ctx.db.select().from(expenses).orderBy(desc(expenses.date)).$dynamic()
    if (args.category) {
      query = query.where(eq(expenses.category, args.category))
    }
    if (args.limit) {
      query = query.limit(args.limit)
    }
    return { result: query.all() }
  },
})
