import { and, desc, eq, gte, lt, sum, count, type SQL } from 'drizzle-orm'
import type { FaceResolve, ToolParameter } from '@moumantai/app'
import { expenses } from '../../schema.ts'

/** Shape of view-state params accepted by the summary face. */
export type SummaryParams = {
  /** YYYY-MM. Defaults to current month. */
  month?: string
  /** Category id (e.g. "food"). Defaults to all categories. */
  category?: string
}

/**
 * View-state declaration, shared by both size variants.
 *
 * A v2 artifact registers every size variant of a face as its own entry in
 * `spec.faces`, and the framework reads `params` / `viewToolDescription` from
 * the first one registered. Declaring them once here is what keeps the
 * `view_summary` tool the model sees identical whichever variant a device is
 * looking at.
 */
export const summaryParams: Record<string, ToolParameter> = {
  month: {
    type: 'string',
    description: 'Month to summarize, format YYYY-MM (e.g. "2026-04"). Defaults to the current month.',
  },
  category: {
    type: 'string',
    description: 'Category id (e.g. "food", "transport") to filter by. Omit to include all categories.',
  },
}

export const summaryViewToolDescription =
  'Show monthly spend summary on the Summary face. Pass `month` (YYYY-MM) to view a specific month, ' +
  '`category` (id) to filter by category. Omit either to use defaults (current month, all categories). ' +
  'Pass `{}` to reset to defaults.'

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

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

function titleCase(value: string | null | undefined): string {
  const s = (value ?? '').trim()
  if (!s) return 'Other'
  return s[0]!.toUpperCase() + s.slice(1)
}

function formatShortDate(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '')
  if (!m) return ''
  const monthIdx = Number(m[2]) - 1
  const day = Number(m[3])
  return monthIdx >= 0 && monthIdx < 12 ? `${MONTHS_SHORT[monthIdx]} ${day}` : ''
}

function formatMonthLabel(yyyyMm: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(yyyyMm)
  if (!m) return yyyyMm
  const monthIdx = Number(m[2]) - 1
  return monthIdx >= 0 && monthIdx < 12 ? `${MONTHS_SHORT[monthIdx]} ${m[1]}` : yyyyMm
}

/**
 * Shared resolver for the summary face (all size variants).
 *
 * Typed as `FaceResolve`, so the one place view-state is narrowed to this
 * face's own param shape is the first line: the SDK hands every resolver
 * `Record<string, unknown>` (there is no per-face param generic).
 */
export const resolve: FaceResolve = ({ db, params }) => {
  const view = params as SummaryParams
  const month = view.month ?? currentMonth()
  const category = view.category ?? null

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

  const recent_expenses = recentExpenses.map(r => {
    const amount_display = `$${Number(r.amount).toFixed(2)}`
    const catLabel = titleCase(r.category)
    const dateLabel = formatShortDate(r.date)
    return {
      ...r,
      amount_display,
      supporting_display: dateLabel ? `${catLabel} · ${dateLabel}` : catLabel,
      compact_supporting: `${amount_display} · ${catLabel}`,
    }
  })

  const totalCount = agg?.count ?? 0
  const countLabel = totalCount === 1 ? '1 expense' : `${totalCount} expenses`
  const scopeBits = [formatMonthLabel(month)]
  if (category) scopeBits.push(titleCase(category))
  scopeBits.push(countLabel)

  return {
    summary: {
      total: `$${Number(agg?.total ?? 0).toFixed(2)}`,
      count: totalCount,
      month,
      category: category ?? 'all',
      subtitle: scopeBits.join(' · '),
    },
    recent_expenses,
    is_empty: recent_expenses.length === 0,
  }
}
