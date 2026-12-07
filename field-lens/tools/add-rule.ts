import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { decision_rules } from '../schema.ts'
import { RULE_CATEGORIES } from '../context.ts'

export default defineTool({
  name: 'add_rule',
  description:
    'Add a personal decision rule (diet, budget, shopping, or general) that Field Lens consults before judging real-world captures.',
  invocation: { model: true, ui: 'direct' },
  input: z.object({
    category: z
      .enum(RULE_CATEGORIES)
      .describe("Rule category: 'diet', 'budget', 'shopping', or 'general'"),
    label: z
      .string()
      .trim()
      .min(1)
      .describe('Short rule label (e.g. "High protein snack", "Lunch under $18", "No peanuts")'),
    rule_text: z
      .string()
      .trim()
      .min(1)
      .describe('Full preference criteria used when judging captures'),
    active: z
      .boolean()
      .optional()
      .describe('Whether the rule is active immediately (default true)'),
  }),
  execute: async (ctx, args) => {
    const rows = ctx.db
      .insert(decision_rules)
      .values({
        category: args.category,
        label: args.label,
        rule_text: args.rule_text,
        active: args.active === false ? 0 : 1,
      })
      .returning()
      .all()

    const saved = rows[0]
    if (!saved) {
      return { result: null, error: 'Failed to create decision rule' }
    }

    return {
      result: {
        success: true,
        id: saved.id,
        rule: {
          ...saved,
          active: saved.active === 1,
        },
      },
    }
  },
})
