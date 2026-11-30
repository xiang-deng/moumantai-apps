import type { FaceResolve } from '@moumantai/app'
import { sum, count, desc, gte, sql } from 'drizzle-orm'
import { expenses } from '../../schema.ts'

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
function titleCase(value: string): string {
  const s = value.trim()
  return s ? s[0]!.toUpperCase() + s.slice(1) : 'Uncategorized'
}

export const resolve: FaceResolve = ({ db }) => {
  const since = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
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

  const totals = rawRows.map(r => ({
    category: titleCase(r.category),
    total: Number(r.total ?? 0),
    count: Number(r.n ?? 0),
  }))
  const total_all = totals.reduce((s, c) => s + c.total, 0)

  const fmt = (n: number) => `$${n.toFixed(2)}`
  const pct = (n: number) => (total_all > 0 ? Math.round((n / total_all) * 100) : 0)

  const formatRow = (r: { category: string; total: number; count: number }) => {
    const percent_of_total = pct(r.total)
    const amount_display = fmt(r.total)
    const itemsLabel = r.count === 1 ? '1 item' : `${r.count} items`
    return {
      category: r.category,
      amount_display,
      percent_of_total,
      supporting_display: `${amount_display} · ${percent_of_total}%`,
      detail_display: `${percent_of_total}% · ${itemsLabel}`,
    }
  }

  const all_rows = totals.map(formatRow)
  const [first, ...rest] = totals
  const top = first
    ? {
        category: first.category,
        amount_display: fmt(first.total),
        subtitle: `${pct(first.total)}% of ${fmt(total_all)} · ${first.count === 1 ? '1 item' : `${first.count} items`}`,
      }
    : { category: '—', amount_display: '$0.00', subtitle: '' }

  const rows = rest.map(formatRow)

  return {
    top,
    rows,
    all_rows,
    total_all_display: fmt(total_all),
    days: DAYS,
    has_data: rawRows.length > 0,
    is_empty: rawRows.length === 0,
  }
}
