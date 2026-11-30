import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { sum, count, desc, gte, sql } from 'drizzle-orm'
import { expenses } from '../schema.ts'

/**
 * Category breakdown for the last N days. Mirrors the categories face's
 * resolver so the LLM can answer "where did my money go?" by voice.
 * Rows with no category are bucketed as "Uncategorized".
 */
export default defineTool({
  name: 'categories_summary',
  description: 'Aggregate spending by category over the last N days (default 30, must be positive), sorted by total descending.',
  input: z.object({
    days_back: z.number().positive().int().optional()
      .describe('Window size in days (default 30, must be positive)'),
  }),
  execute: async (ctx, args) => {
    // The schema already refuses a negative or fractional window, so the
    // default is the only fallback left — a v1-style Number() coercion here
    // would just re-check what zod validated.
    const days = args.days_back ?? 30
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
    const cat = sql<string>`coalesce(${expenses.category}, 'Uncategorized')`

    const rows = ctx.db.select({
      category: cat,
      total: sum(expenses.amount),
      n: count(),
    })
      .from(expenses)
      .where(gte(expenses.date, since))
      .groupBy(cat)
      .orderBy(desc(sum(expenses.amount)))
      .all()

    const categories = rows.map(r => ({
      category: r.category,
      total: Number(r.total ?? 0),
      count: Number(r.n),
    }))
    const total_all = categories.reduce((s, c) => s + c.total, 0)

    return { result: { categories, total_all, days } }
  },
})
