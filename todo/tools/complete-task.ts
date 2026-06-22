import { defineTool } from 'moumantai'
import { eq } from 'drizzle-orm'
import { tasks } from '../schema.js'

export default defineTool({
  name: 'complete_task',
  description: 'Mark a task as completed.',
  parameters: {
    id: { type: 'string', required: true, description: 'Task id' },
  },
  execute: async ({ params, db }) => {
    const id = params.id as string
    const existing = db.select().from(tasks).where(eq(tasks.id, id)).get()
    if (!existing) {
      return { result: null, error: 'Task not found' }
    }
    db.update(tasks)
      .set({ completed_at: new Date().toISOString() })
      .where(eq(tasks.id, id))
      .run()
    return { result: { success: true, id } }
  },
})
