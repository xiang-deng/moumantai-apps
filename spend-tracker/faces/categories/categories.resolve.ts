import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { sum, count, desc, gte, sql } from 'drizzle-orm'
import { expenses } from '../../schema.js'

const DAYS = 30

/**
 * Categories face resolver — last 30 days of spending grouped by category.
 *
 * Output shape:
 *   - top:  { category, amount_display }  — highest-spending category (hero card)
 *   - rows: [{ category, amount_display, percent_of_total }, ...]  — the rest
 *
 * The top row is split out so the hero card can use `displayMedium` typography.
 */
export function resolve({ db }: { db: BetterSQLite3Database }) {
  const since = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000).toISOString()
  const cat = sql<string>`coalesce(${expenses.category}, 'Uncategorized')`

  const rawRows = db.select({
    category: cat,
    total: sum(expenses.amount),
    n: count(),
  })
    .from(expenses)
    .where(gte(expenses.date, since))
    .groupBy(cat)
    .orderBy(desc(sum(expenses.amount)))
    .all()

  const totals = rawRows.map(r => ({ category: r.category, total: Number(r.total ?? 0) }))
  const total_all = totals.reduce((s, c) => s + c.total, 0)

  const fmt = (n: number) => `$${n.toFixed(2)}`
  const pct = (n: number) => total_all > 0 ? Math.round((n / total_all) * 100) : 0

  const [first, ...rest] = totals
  const top = first
    ? { category: first.category, amount_display: fmt(first.total) }
    : { category: '—', amount_display: '$0.00' }

  const rows = rest.map(r => ({
    category: r.category,
    amount_display: fmt(r.total),
    percent_of_total: pct(r.total),
  }))

  return {
    top,
    rows,
    total_all_display: fmt(total_all),
    days: DAYS,
    is_empty: rawRows.length === 0,
  }
}
