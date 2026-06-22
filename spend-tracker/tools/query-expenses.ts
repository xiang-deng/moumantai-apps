import { defineTool } from 'moumantai'
import { desc, eq } from 'drizzle-orm'
import { expenses } from '../schema.js'

export default defineTool({
  name: 'query_expenses',
  description: 'List expenses, optionally filtered by category',
  parameters: {
    category: { type: 'string', description: 'Filter by category name' },
    limit: { type: 'number', description: 'Max results to return' },
  },
  execute: async ({ params, db }) => {
    let query = db.select().from(expenses).orderBy(desc(expenses.date)).$dynamic()
    if (params.category) {
      query = query.where(eq(expenses.category, params.category as string))
    }
    if (params.limit) {
      query = query.limit(params.limit as number)
    }
    return { result: query.all() }
  },
})
