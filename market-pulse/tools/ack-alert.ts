import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { defineTool } from '@moumantai/app'
import { catalyst_alerts } from '../schema.ts'

export default defineTool({
  name: 'ack_alert',
  description: 'Acknowledge a single catalyst alert by its id.',
  input: z.object({
    id: z.string().trim().min(1).describe('Alert id to acknowledge'),
  }),
  invocation: { model: true, ui: 'direct' },
  execute: async (ctx, args) => {
    const existing = ctx.db
      .select()
      .from(catalyst_alerts)
      .where(eq(catalyst_alerts.id, args.id))
      .get()

    if (!existing) {
      return { result: null, error: `Alert "${args.id}" not found.` }
    }

    if (existing.acknowledged === 1) {
      return {
        result: {
          acknowledged: true,
          already_acknowledged: true,
          id: existing.id,
          symbol: existing.symbol,
        },
      }
    }

    ctx.db
      .update(catalyst_alerts)
      .set({ acknowledged: 1 })
      .where(eq(catalyst_alerts.id, existing.id))
      .run()

    return {
      result: {
        acknowledged: true,
        already_acknowledged: false,
        id: existing.id,
        symbol: existing.symbol,
      },
    }
  },
})
