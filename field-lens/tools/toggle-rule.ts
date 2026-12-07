import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { defineTool } from '@moumantai/app'
import { decision_rules } from '../schema.ts'

export default defineTool({
  name: 'toggle_rule',
  description: 'Enable or pause a personal Field Lens decision rule.',
  invocation: { model: true, ui: 'direct' },
  input: z.object({
    id: z.string().trim().min(1).describe('Decision rule id to toggle'),
  }),
  execute: async (ctx, args) => {
    const existing = ctx.db
      .select()
      .from(decision_rules)
      .where(eq(decision_rules.id, args.id))
      .get()
    if (!existing) {
      return { result: null, error: `Decision rule "${args.id}" not found` }
    }

    const nextActive = existing.active === 1 ? 0 : 1
    ctx.db
      .update(decision_rules)
      .set({ active: nextActive })
      .where(eq(decision_rules.id, args.id))
      .run()

    return {
      result: {
        success: true,
        id: existing.id,
        label: existing.label,
        active: nextActive === 1,
      },
    }
  },
})
