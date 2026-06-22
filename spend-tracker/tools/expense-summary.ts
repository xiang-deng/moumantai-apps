import { defineTool } from 'moumantai'
import { sum, count } from 'drizzle-orm'
import { expenses } from '../schema.js'

export default defineTool({
  name: 'expense_summary',
  description: 'Get aggregate expense statistics',
  parameters: {},
  execute: async ({ db }) => {
    const row = db.select({
      total: sum(expenses.amount),
      count: count(),
    }).from(expenses).get()
    return {
      result: {
        total: Number(row?.total ?? 0),
        count: row?.count ?? 0,
      },
    }
  },
})
