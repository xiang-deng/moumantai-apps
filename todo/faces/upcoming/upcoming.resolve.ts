import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { and, asc, gte, isNull, lte } from 'drizzle-orm'
import { tasks } from '../../schema.js'
import { addDaysIso, dayLabel, getTodayUtc, weekRangeLabel } from '../../utils/dates.js'
import { priorityRowFields, rankPriority } from '../../utils/priority.js'

export type UpcomingParams = {
  /** 'all' (default) or 'high'. */
  priority_filter?: 'all' | 'high'
  /** Look-ahead window in days. Default 7. */
  range_days?: 7 | 14 | 30
}

const VALID_RANGES = [7, 14, 30] as const

export function resolve({
  db,
  params,
}: { db: BetterSQLite3Database; params: UpcomingParams }) {
  const today = getTodayUtc()
  const tomorrow = addDaysIso(today, 1)
  const priorityFilter = params.priority_filter ?? 'all'
  const rangeDays = (VALID_RANGES as readonly number[]).includes(params.range_days as number)
    ? (params.range_days as 7 | 14 | 30)
    : 7
  const end = addDaysIso(today, rangeDays - 1)

  const rows = db.select().from(tasks)
    .where(and(
      isNull(tasks.completed_at),
      gte(tasks.due_date, today),
      lte(tasks.due_date, end),
    ))
    .orderBy(asc(tasks.due_date))
    .all()

  const filtered = rows.filter(t => priorityFilter === 'all' || t.priority === 'high')

  // Sort within each day by priority, then flatten.
  const byDay = new Map<string, typeof rows>()
  for (const t of filtered) {
    const k = t.due_date!
    const list = byDay.get(k) ?? []
    list.push(t)
    byDay.set(k, list)
  }
  const sortedDayKeys = [...byDay.keys()].sort()
  const dayCounts = new Map<string, number>()
  for (const [k, list] of byDay) {
    list.sort((a, b) => rankPriority(a.priority) - rankPriority(b.priority))
    dayCounts.set(k, list.length)
  }

  // Flat array — first task of each day group carries show_day_header=true so
  // a single list template renders day-header rows and bare rows without nesting.
  const tasksOut: Array<Record<string, unknown>> = []
  for (const k of sortedDayKeys) {
    const list = byDay.get(k)!
    const header = `${dayLabel(k, today, tomorrow)} · ${list.length}`
    list.forEach((t, i) => {
      tasksOut.push({
        id: t.id,
        title: t.title,
        priority: t.priority,
        due_date: t.due_date!,
        ...priorityRowFields(t.priority),
        show_day_header: i === 0,
        day_header_label: i === 0 ? header : '',
        // Watch supporting line — day without count (no section headers on watch).
        day_label: dayLabel(k, today, tomorrow),
      })
    })
  }

  const totalCount = tasksOut.length
  const headlineCount = totalCount === 0
    ? `Clear ${rangeDays === 7 ? 'week' : `${rangeDays} days`} ahead`
    : totalCount === 1 ? '1 scheduled' : `${totalCount} scheduled`

  return {
    range: { start: today, end, days: rangeDays },
    summary: {
      total_count: totalCount,
      range_label: weekRangeLabel(today, end),
      headline: `${weekRangeLabel(today, end)}  ·  ${headlineCount}`,
      has_tasks: totalCount > 0,
      // Materialized inverse: renderer `visible` can't negate a path.
      is_empty: totalCount === 0,
      filter_all_selected: priorityFilter === 'all',
      filter_high_selected: priorityFilter === 'high',
      range_7_selected: rangeDays === 7,
      range_14_selected: rangeDays === 14,
      range_30_selected: rangeDays === 30,
    },
    tasks: tasksOut,
  }
}
