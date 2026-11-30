import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { eq } from 'drizzle-orm'
import { tasks } from '../schema.ts'

export default defineTool({
  name: 'delete_task',
  description: 'Delete a task by id.',
  input: z.object({
    id: z.string().describe('Task id'),
  }),
  execute: async (ctx, args) => {
    const existing = ctx.db.select().from(tasks).where(eq(tasks.id, args.id)).get()
    if (!existing) {
      return { result: null, error: 'Task not found' }
    }
    ctx.db.delete(tasks).where(eq(tasks.id, args.id)).run()
    return { result: { success: true, id: args.id } }
  },
})
