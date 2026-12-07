import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { defineTool } from '@moumantai/app'
import { catalyst_alerts } from '../schema.ts'

export default defineTool({
  name: 'ack_all_alerts',
  description: 'Acknowledge all currently open (unacknowledged) catalyst alerts.',
  input: z.object({}),
  invocation: { model: true, ui: 'direct' },
  execute: async (ctx) => {
    const open = ctx.db
      .select({ id: catalyst_alerts.id })
      .from(catalyst_alerts)
      .where(eq(catalyst_alerts.acknowledged, 0))
      .all()

    if (open.length > 0) {
      ctx.db
        .update(catalyst_alerts)
        .set({ acknowledged: 1 })
        .where(eq(catalyst_alerts.acknowledged, 0))
        .run()
    }

    return {
      result: {
        acknowledged_count: open.length,
      },
    }
  },
})
