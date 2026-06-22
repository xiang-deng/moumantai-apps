import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { and, asc, desc, isNull } from 'drizzle-orm'
import { tasks } from '../../schema.js'
import { priorityRowFields, rankPriority } from '../../utils/priority.js'

export type InboxParams = {
  /** 'all' (default) or 'high'. */
  priority_filter?: 'all' | 'high'
  /** 'priority' (default) or 'newest'. */
  sort?: 'priority' | 'newest'
}

export function resolve({
  db,
  params,
}: { db: BetterSQLite3Database; params: InboxParams }) {
  const priorityFilter = params.priority_filter ?? 'all'
  const sort = params.sort ?? 'priority'

  const orderBy = sort === 'newest' ? desc(tasks.createdAt) : asc(tasks.createdAt)
  const rows = db.select().from(tasks)
    .where(and(isNull(tasks.completed_at), isNull(tasks.due_date)))
    .orderBy(orderBy)
    .all()

  const filtered = rows.filter(t => priorityFilter === 'all' || t.priority === 'high')

  const tasksOut = sort === 'priority'
    ? [...filtered].sort((a, b) => {
        const pd = rankPriority(a.priority) - rankPriority(b.priority)
        if (pd !== 0) return pd
        return (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
      })
    : filtered

  const display = tasksOut.map(t => ({
    id: t.id,
    title: t.title,
    priority: t.priority,
    ...priorityRowFields(t.priority),
  }))

  const count = display.length
  const headline = count === 0
    ? 'Inbox empty'
    : count === 1 ? '1 unscheduled' : `${count} unscheduled`
  const hint = count === 0
    ? 'Tap + to capture an idea'
    : 'Tap a row’s circle to complete'

  return {
    summary: {
      total_count: count,
      headline,
      hint,
      has_tasks: count > 0,
      // Materialized inverse: renderer `visible` can't negate a path.
      is_empty: count === 0,
      filter_all_selected: priorityFilter === 'all',
      filter_high_selected: priorityFilter === 'high',
      sort_priority_selected: sort === 'priority',
      sort_newest_selected: sort === 'newest',
    },
    tasks: display,
  }
}
