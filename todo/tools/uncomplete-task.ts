import { defineTool } from 'moumantai'
import { eq } from 'drizzle-orm'
import { tasks } from '../schema.js'

export default defineTool({
  name: 'uncomplete_task',
  description: 'Mark a task as not-yet-completed (undo a completion).',
  parameters: {
    id: { type: 'string', required: true, description: 'Task id' },
  },
  execute: async ({ params, db }) => {
    const id = params.id as string
    const existing = db.select().from(tasks).where(eq(tasks.id, id)).get()
    if (!existing) {
      return { result: null, error: 'Task not found' }
    }
    db.update(tasks).set({ completed_at: null }).where(eq(tasks.id, id)).run()
    return { result: { success: true, id } }
  },
})
