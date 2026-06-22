import { defineTool } from 'moumantai'
import { expenses } from '../schema.js'

export default defineTool({
  name: 'add_expense',
  description: 'Add a new expense entry',
  parameters: {
    amount: { type: 'number', required: true, description: 'Amount in dollars' },
    description: { type: 'string', required: true, description: 'What was purchased' },
    category: { type: 'string', description: 'Expense category (e.g. food, transport)' },
  },
  execute: async ({ params, db }) => {
    const rows = db.insert(expenses).values({
      amount: params.amount as number,
      description: params.description as string,
      category: (params.category as string) ?? 'other',
      date: new Date().toISOString(),
    }).returning().all()
    return { result: { success: true, id: rows[0]!.id } }
  },
})
