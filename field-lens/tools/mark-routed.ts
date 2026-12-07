import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { defineTool } from '@moumantai/app'
import { captures } from '../schema.ts'

export default defineTool({
  name: 'mark_routed',
  description:
    'Mark a Field Lens capture as routed/confirmed after logging it to its target app (diet-tracker, spend-tracker, or todo), recording the routed timestamp.',
  invocation: { model: true, ui: 'direct' },
  input: z.object({
    id: z.string().trim().min(1).describe('Capture id to mark as routed'),
  }),
  execute: async (ctx, args) => {
    const existing = ctx.db.select().from(captures).where(eq(captures.id, args.id)).get()
    if (!existing) {
      return { result: null, error: `Capture "${args.id}" not found` }
    }

    const routedAt = existing.routed_at ?? new Date().toISOString()
    ctx.db
      .update(captures)
      .set({ routed: 1, routed_at: routedAt })
      .where(eq(captures.id, args.id))
      .run()

    return {
      result: {
        success: true,
        id: existing.id,
        title: existing.title,
        target_app: existing.target_app,
        routed: true,
        routed_at: routedAt,
      },
    }
  },
})
