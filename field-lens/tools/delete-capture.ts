import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { defineTool } from '@moumantai/app'
import { captures } from '../schema.ts'

export default defineTool({
  name: 'delete_capture',
  description: 'Delete a saved capture from the Field Lens visual memory vault.',
  invocation: { model: true, ui: 'direct' },
  input: z.object({
    id: z.string().trim().min(1).describe('Capture id to delete'),
  }),
  execute: async (ctx, args) => {
    const existing = ctx.db.select().from(captures).where(eq(captures.id, args.id)).get()
    if (!existing) {
      return { result: null, error: `Capture "${args.id}" not found` }
    }

    ctx.db.delete(captures).where(eq(captures.id, args.id)).run()
    return {
      result: {
        success: true,
        id: existing.id,
        title: existing.title,
      },
    }
  },
})
