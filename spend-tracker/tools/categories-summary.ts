import { defineTool } from 'moumantai'
import { sum, count, desc, gte, sql } from 'drizzle-orm'
import { expenses } from '../schema.js'

/**
 * Category breakdown for the last N days. Mirrors the categories face's
 * resolver so the LLM can answer "where did my money go?" by voice.
 * Rows with no category are bucketed as "Uncategorized".
 */
export default defineTool({
  name: 'categories_summary',
  description: 'Aggregate spending by category over the last N days (default 30, must be positive), sorted by total descending.',
  parameters: {
    days_back: { type: 'number', description: 'Window size in days (default 30, must be positive)' },
  },
  execute: async ({ params, db }) => {
    // Coerce defensively — a negative/NaN value would slide the cutoff into
    // the future and silently return zero rows.
    const raw = Number(params.days_back ?? 30)
    const days = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 30
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
    const cat = sql<string>`coalesce(${expenses.category}, 'Uncategorized')`

    const rows = db.select({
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
