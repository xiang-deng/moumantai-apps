import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { expenses } from '../schema.ts'

export default defineTool({
  name: 'add_expense',
  description: 'Add a new expense entry',
  // Tapped from the Summary face's "Add expense" chip, so the UI may run it
  // directly; the client collects `amount` / `description` in a modal built
  // from this schema.
  invocation: { model: true, ui: 'direct' },
  input: z.object({
    amount: z.number().positive().describe('Amount in dollars (must be > 0)'),
    description: z.string().trim().min(1).describe('What was purchased'),
    category: z.string().trim().optional().describe('Expense category (e.g. food, transport)'),
  }),
  execute: async (ctx, args) => {
    const rows = ctx.db.insert(expenses).values({
      amount: args.amount,
      description: args.description,
      category: args.category && args.category.length > 0 ? args.category : 'other',
      date: new Date().toISOString(),
    }).returning().all()
    return { result: { success: true, id: rows[0]!.id } }
  },
})
