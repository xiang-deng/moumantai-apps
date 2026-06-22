import { and, desc, eq, gte, lt, sum, count, type SQL } from 'drizzle-orm'
import { expenses } from '../../schema.js'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'

/** Shape of view-state params accepted by the summary face. */
export type SummaryParams = {
  /** YYYY-MM. Defaults to current month. */
  month?: string
  /** Category id (e.g. "food"). Defaults to all categories. */
  category?: string
}

function currentMonth(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** First day of the next month, exclusive upper bound for filtering. */
function nextMonthStart(yyyyMm: string): string {
  const [yStr, mStr] = yyyyMm.split('-')
  const y = Number(yStr)
  const m = Number(mStr) // 1..12
  if (!Number.isFinite(y) || !Number.isFinite(m)) {
    // Invalid month — fall back to a sentinel that filters nothing meaningful.
    return '9999-12-01'
  }
  const ny = m === 12 ? y + 1 : y
  const nm = m === 12 ? 1 : m + 1
  return `${ny}-${String(nm).padStart(2, '0')}-01`
}

/** Shared resolver for the summary face (all size variants). */
export function resolve({
  db,
  params,
}: { db: BetterSQLite3Database; params: SummaryParams }) {
  const month = params.month ?? currentMonth()
  const category = params.category ?? null

  const monthStart = `${month}-01`
  const monthEnd = nextMonthStart(month)

  const filters: SQL[] = [
    gte(expenses.date, monthStart),
    lt(expenses.date, monthEnd),
  ]
  if (category) filters.push(eq(expenses.category, category))
  const where = and(...filters)

  const agg = db.select({
    total: sum(expenses.amount),
    count: count(),
  }).from(expenses).where(where).get()

  const recentExpenses = db.select().from(expenses)
    .where(where)
    .orderBy(desc(expenses.date))
    .limit(10)
    .all()

  const recent_expenses = recentExpenses.map(r => ({
    ...r,
    amount_display: `$${Number(r.amount).toFixed(2)}`,
  }))

  return {
    summary: {
      total: `$${Number(agg?.total ?? 0).toFixed(2)}`,
      count: agg?.count ?? 0,
      month,
      category: category ?? 'all',
    },
    recent_expenses,
    is_empty: recent_expenses.length === 0,
  }
}
