import { defineTool } from 'moumantai'
import { eq } from 'drizzle-orm'
import { tasks } from '../schema.js'

const VALID_DATE = /^\d{4}-\d{2}-\d{2}$/

export default defineTool({
  name: 'reschedule_task',
  description: "Change a task's due date; omit due_date (or pass empty) to move it to the Inbox.",
  parameters: {
    id: { type: 'string', required: true, description: 'Task id' },
    due_date: { type: 'string', description: "ISO 'YYYY-MM-DD'; omit/empty moves task to Inbox" },
  },
  execute: async ({ params, db }) => {
    const id = params.id as string
    const existing = db.select().from(tasks).where(eq(tasks.id, id)).get()
    if (!existing) {
      return { result: null, error: 'Task not found' }
    }
    const raw = params.due_date as string | undefined
    const dueDate = raw && raw.length > 0 ? raw : null
    if (dueDate && !VALID_DATE.test(dueDate)) {
      return { result: null, error: "due_date must be ISO 'YYYY-MM-DD'" }
    }
    db.update(tasks).set({ due_date: dueDate }).where(eq(tasks.id, id)).run()
    return { result: { success: true, id, due_date: dueDate } }
  },
})
