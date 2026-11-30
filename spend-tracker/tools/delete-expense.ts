import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { eq } from 'drizzle-orm'
import { expenses } from '../schema.ts'

export default defineTool({
  name: 'delete_expense',
  description: 'Delete an expense by ID',
  input: z.object({
    id: z.string().describe('Expense row ID'),
  }),
  execute: async (ctx, args) => {
    const existing = ctx.db.select().from(expenses).where(eq(expenses.id, args.id)).get()
    if (!existing) {
      return { result: null, error: `Expense "${args.id}" not found` }
    }
    ctx.db.delete(expenses).where(eq(expenses.id, args.id)).run()
    return { result: { success: true, deleted: args.id } }
  },
})
