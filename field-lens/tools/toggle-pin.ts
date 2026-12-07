import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { defineTool } from '@moumantai/app'
import { captures } from '../schema.ts'

export default defineTool({
  name: 'toggle_pin',
  description:
    'Pin or unpin a Field Lens capture so critical visual memories (like a parking spot or Wi-Fi label) stay surfaced on Watch and Rokid Glasses.',
  invocation: { model: true, ui: 'direct' },
  input: z.object({
    id: z.string().trim().min(1).describe('Capture id to pin or unpin'),
  }),
  execute: async (ctx, args) => {
    const existing = ctx.db.select().from(captures).where(eq(captures.id, args.id)).get()
    if (!existing) {
      return { result: null, error: `Capture "${args.id}" not found` }
    }

    const nextPinned = existing.pinned === 1 ? 0 : 1
    ctx.db
      .update(captures)
      .set({ pinned: nextPinned })
      .where(eq(captures.id, args.id))
      .run()

    return {
      result: {
        success: true,
        id: existing.id,
        title: existing.title,
        pinned: nextPinned === 1,
      },
    }
  },
})
