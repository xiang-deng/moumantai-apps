import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { eq } from 'drizzle-orm'
import { tasks } from '../schema.ts'

export default defineTool({
  name: 'reschedule_task',
  description: "Change a task's due date; omit due_date (or pass empty) to move it to the Inbox.",
  input: z.object({
    id: z.string().describe('Task id'),
    // `''` stays legal: it is how a caller says "back to the Inbox", so the
    // union is the ISO shape OR the empty string, not a plain string.
    due_date: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal('')]).optional()
      .describe("ISO 'YYYY-MM-DD'; omit/empty moves task to Inbox"),
  }),
  execute: async (ctx, args) => {
    const existing = ctx.db.select().from(tasks).where(eq(tasks.id, args.id)).get()
    if (!existing) {
      return { result: null, error: 'Task not found' }
    }
    const dueDate = args.due_date && args.due_date.length > 0 ? args.due_date : null
    ctx.db.update(tasks).set({ due_date: dueDate }).where(eq(tasks.id, args.id)).run()
    return { result: { success: true, id: args.id, due_date: dueDate } }
  },
})
