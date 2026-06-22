import { defineTool } from 'moumantai'
import { eq } from 'drizzle-orm'
import { expenses } from '../schema.js'

export default defineTool({
  name: 'delete_expense',
  description: 'Delete an expense by ID',
  parameters: {
    id: { type: 'string', required: true, description: 'Expense row ID' },
  },
  execute: async ({ params, db }) => {
    const existing = db.select().from(expenses).where(eq(expenses.id, params.id as string)).get()
    if (!existing) {
      return { result: null, error: `Expense "${params.id}" not found` }
    }
    db.delete(expenses).where(eq(expenses.id, params.id as string)).run()
    return { result: { success: true, deleted: params.id } }
  },
})
