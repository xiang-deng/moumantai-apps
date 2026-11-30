import type { FaceResolve } from '@moumantai/app'
import { and, asc, desc, eq, isNull, lt, sql } from 'drizzle-orm'
import { tasks } from '../../schema.ts'
import { formatMonthDay, formatWeekdayLong, getTodayUtc } from '../../utils/dates.ts'
import { priorityRowFields, rankPriority } from '../../utils/priority.ts'

export type TodayParams = {
  /** 'all' (default) shows every pending priority; 'high' filters to high only.
   *  Affects pending sections (Overdue + Today) only — Logbook is unfiltered. */
  priority_filter?: 'all' | 'high'
}

type Row = typeof tasks.$inferSelect

function pendingRow(t: Row, dueLabel: string) {
  return {
    id: t.id,
    title: t.title,
    priority: t.priority,
    has_due_label: dueLabel.length > 0,
    due_label: dueLabel,
    ...priorityRowFields(t.priority),
  }
}

/**
 * Logbook row. Supporting line shows origin (May 7 / May 6 / Inbox) for
 * context on off-plan completions. Priority chip hidden — no live priority
 * on completed work.
 */
function logbookRow(t: Row) {
  let dueLabel: string
  if (!t.due_date) dueLabel = 'Inbox'
  else dueLabel = formatMonthDay(t.due_date)
  return {
    id: t.id,
    title: t.title,
    priority: t.priority,
    has_due_label: true,
    due_label: dueLabel,
    ...priorityRowFields(t.priority),
    show_priority_chip: false, // override — quiet the priority chip in Logbook
  }
}

function sortByPriority(rows: Row[]): Row[] {
  return [...rows].sort((a, b) => rankPriority(a.priority) - rankPriority(b.priority))
}

export const resolve: FaceResolve = (ctx) => {
  const db = ctx.db
  const params = ctx.params as TodayParams
  const today = getTodayUtc()
  const priorityFilter = params.priority_filter ?? 'all'

  // Pending — anchored on plan date.
  const todayPendingRows = db.select().from(tasks)
    .where(and(eq(tasks.due_date, today), isNull(tasks.completed_at)))
    .all()
  const overduePendingRows = db.select().from(tasks)
    .where(and(isNull(tasks.completed_at), lt(tasks.due_date, today)))
    .orderBy(asc(tasks.due_date))
    .all()

  // Logbook — anchored on activity date. ANY task whose completed_at fell
  // on today UTC, regardless of due_date (today / overdue / future / inbox).
  const completedTodayRows = db.select().from(tasks)
    .where(sql`substr(${tasks.completed_at}, 1, 10) = ${today}`)
    .orderBy(desc(tasks.completed_at))
    .all()

  const matchesPriority = (t: Row) => priorityFilter === 'all' || t.priority === 'high'

  const overdueTasks = sortByPriority(overduePendingRows.filter(matchesPriority))
    .map(t => pendingRow(t, t.due_date ? `Overdue · ${formatMonthDay(t.due_date)}` : 'Overdue'))

  const todayTasks = sortByPriority(todayPendingRows.filter(matchesPriority))
    .map(t => pendingRow(t, ''))

  // Logbook is unfiltered — it's a record, not a queue.
  const completedTodayTasks = completedTodayRows.map(t => logbookRow(t))

  const pendingTodayCount = todayPendingRows.length
  const overdueCount = overduePendingRows.length
  const completedTodayCount = completedTodayRows.length

  // Watch ring uses plan-date semantics: numerator = tasks scheduled-today
  // AND completed-today; denominator = total scheduled-today. Off-plan
  // completions (overdue/future/inbox) appear in Logbook but don't move the ring.
  const completedFromTodayPlan = completedTodayRows.filter(t => t.due_date === today).length
  const scheduledTodayTotal = pendingTodayCount + completedFromTodayPlan
  const ringPercent = scheduledTodayTotal === 0
    ? 100
    : Math.round((completedFromTodayPlan / scheduledTodayTotal) * 100)

  let ringLabel: string
  let ringSublabel: string
  let watchHeadline: string
  if (scheduledTodayTotal === 0 && overdueCount === 0) {
    ringLabel = '0'
    ringSublabel = 'today'
    watchHeadline = completedTodayCount > 0
      ? (completedTodayCount === 1 ? '1 done' : `${completedTodayCount} done`)
      : 'Nothing today'
  } else if (scheduledTodayTotal === 0 && overdueCount > 0) {
    ringLabel = String(overdueCount)
    ringSublabel = 'overdue'
    watchHeadline = overdueCount === 1 ? '1 overdue' : `${overdueCount} overdue`
  } else {
    ringLabel = `${completedFromTodayPlan}/${scheduledTodayTotal}`
    ringSublabel = 'done'
    watchHeadline = pendingTodayCount === 0
      ? 'Plan clear'
      : pendingTodayCount === 1 ? '1 to do' : `${pendingTodayCount} to do`
  }

  // Phone stat line — three spans, each visibility-gated. When everything
  // pending is empty, the stat line collapses entirely and the celebration
  // block takes its place.
  const phonePending = pendingTodayCount + overdueCount
  const showCelebration = phonePending === 0
  const celebrationDoneText = completedTodayCount === 1
    ? '1 done today'
    : completedTodayCount > 0 ? `${completedTodayCount} done today` : ''

  return {
    summary: {
      date: today,
      weekday_date_label: formatWeekdayLong(today),
      // Pending-side counts.
      pending_today_count: pendingTodayCount,
      overdue_count: overdueCount,
      completed_today_count: completedTodayCount,
      // Stat line — text + per-span visibility. Sep flags prevent orphan bullets.
      stat_pending_text: pendingTodayCount === 1 ? '1 to do' : `${pendingTodayCount} to do`,
      show_stat_pending: pendingTodayCount > 0,
      stat_overdue_text: overdueCount === 1 ? '1 overdue' : `${overdueCount} overdue`,
      show_stat_overdue: overdueCount > 0,
      stat_done_text: celebrationDoneText,
      show_stat_done: completedTodayCount > 0,
      show_stat_sep_1: pendingTodayCount > 0 && overdueCount > 0,
      show_stat_sep_2: completedTodayCount > 0 && (pendingTodayCount > 0 || overdueCount > 0),
      show_stat_line: !showCelebration,
      // Celebration block replaces stat line when nothing pending.
      show_celebration: showCelebration,
      celebration_headline: 'All clear for today',
      celebration_done_text: celebrationDoneText,
      show_celebration_done: celebrationDoneText.length > 0,
      // Watch ring fields.
      ring_label: ringLabel,
      ring_sublabel: ringSublabel,
      percent_complete: ringPercent,
      watch_headline: watchHeadline,
      show_overdue_pill: overdueCount > 0,
      overdue_pill_text: overdueCount === 1 ? 'OVERDUE 1' : `OVERDUE ${overdueCount}`,
      show_clear_pill: overdueCount === 0 && scheduledTodayTotal > 0 && pendingTodayCount === 0,
      // Section headers (visibility-gated).
      show_overdue_section: overdueTasks.length > 0,
      overdue_section_label: `Overdue · ${overdueTasks.length}`,
      show_today_section: todayTasks.length > 0,
      today_section_label: `Today · ${todayTasks.length}`,
      show_completed_section: completedTodayTasks.length > 0,
      completed_section_label: `Completed today · ${completedTodayTasks.length}`,
      show_watch_empty:
        overdueTasks.length === 0 && todayTasks.length === 0 && completedTodayTasks.length === 0,
      // Filter chip selected-state (pending sections only).
      filter_all_selected: priorityFilter === 'all',
      filter_high_selected: priorityFilter === 'high',
    },
    overdue_tasks: overdueTasks,
    today_tasks: todayTasks,
    completed_today_tasks: completedTodayTasks,
  }
}
