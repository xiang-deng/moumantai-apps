import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { tasks } from '../schema.ts'

export default defineTool({
  name: 'add_task',
  description: 'Add a new task. Omit due_date to place it in the Inbox (unscheduled).',
  invocation: { model: true, ui: 'direct' },
  // Everything v1 hand-checked inside `execute` — the priority taxonomy, the
  // ISO-date shape, a title that is only whitespace — is now the schema, so a
  // bad call never reaches the body and the client can build a modal from it.
  input: z.object({
    title: z.string().trim().min(1).describe('Short task description'),
    priority: z.enum(['low', 'medium', 'high']).optional()
      .describe("One of 'low' | 'medium' | 'high' (default 'medium')"),
    due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
      .describe("ISO date 'YYYY-MM-DD'; omit for Inbox"),
    notes: z.string().optional().describe('Optional longer detail'),
  }),
  execute: async (ctx, args) => {
    const rows = ctx.db.insert(tasks).values({
      title: args.title,
      priority: args.priority ?? 'medium',
      due_date: args.due_date ?? null,
      notes: args.notes ?? null,
    }).returning().all()
    return { result: { success: true, id: rows[0]!.id } }
  },
})
