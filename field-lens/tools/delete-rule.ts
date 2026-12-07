import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { defineTool } from '@moumantai/app'
import { decision_rules } from '../schema.ts'

export default defineTool({
  name: 'delete_rule',
  description: 'Delete a personal Field Lens decision rule.',
  invocation: { model: true, ui: 'direct' },
  input: z.object({
    id: z.string().trim().min(1).describe('Decision rule id to delete'),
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

    ctx.db.delete(decision_rules).where(eq(decision_rules.id, args.id)).run()
    return {
      result: {
        success: true,
        id: existing.id,
        label: existing.label,
      },
    }
  },
})
