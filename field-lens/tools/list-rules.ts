import { z } from 'zod'
import { and, desc, eq, type SQL } from 'drizzle-orm'
import { defineTool } from '@moumantai/app'
import { decision_rules } from '../schema.ts'
import { RULE_CATEGORIES } from '../context.ts'

export default defineTool({
  name: 'list_rules',
  description:
    'List personal Field Lens decision rules. Call this before evaluating any real-world capture so your verdict reflects the user’s diet, budget, shopping, and general criteria.',
  invocation: { model: true, ui: 'forbidden' },
  input: z.object({
    category: z
      .enum(RULE_CATEGORIES)
      .optional()
      .describe("Optional category filter: 'diet', 'budget', 'shopping', or 'general'"),
    active_only: z
      .boolean()
      .optional()
      .describe('If true, return only active rules (default false)'),
  }),
  execute: async (ctx, args) => {
    const filters: SQL[] = []
    if (args.category) filters.push(eq(decision_rules.category, args.category))
    if (args.active_only) filters.push(eq(decision_rules.active, 1))

    const baseQuery = ctx.db
      .select()
      .from(decision_rules)
      .orderBy(desc(decision_rules.active), desc(decision_rules.createdAt))
      .$dynamic()

    const rows = (filters.length > 0 ? baseQuery.where(and(...filters)) : baseQuery).all()
    const rules = rows.map((r) => ({
      id: r.id,
      category: r.category,
      label: r.label,
      rule_text: r.rule_text,
      active: r.active === 1,
    }))
    const activeCount = rules.filter((r) => r.active).length

    return {
      result: {
        count: rules.length,
        active_count: activeCount,
        rules,
      },
    }
  },
})
