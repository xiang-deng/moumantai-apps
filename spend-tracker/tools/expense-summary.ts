import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { sum, count } from 'drizzle-orm'
import { expenses } from '../schema.ts'

export default defineTool({
  name: 'expense_summary',
  description: 'Get aggregate expense statistics',
  input: z.object({}),
  execute: async (ctx) => {
    const row = ctx.db.select({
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
