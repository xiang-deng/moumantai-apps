import { defineFace } from '@moumantai/app'
import { scaffold, column, text, progressRing, list, listItem, emptyState, pathRef, hero } from '@moumantai/app/ui'
import { resolve } from './today.resolve.ts'

/**
 * Compact (watch): ring hero + sectioned task lists.
 *
 * State × time rule (see references/ux.md):
 *   - Overdue + Today rows anchor on plan date (due_date).
 *   - Logbook (Completed today) anchors on activity date (completed_at).
 *   Logbook stays visible on watch so "what did I do today?" chat queries
 *   agree with what's on screen.
 *
 * No row-level tap action on watch — accidental taps during rotary scroll
 * would complete/uncomplete with no undo. Completion goes through chat or
 * the phone face's explicit checkbox.
 */
export default defineFace({
  id: 'today',
  label: 'Today',
  position: 0,
  kind: 'compact',
  params: {
    priority_filter: { type: 'string', description: "'all' or 'high'." },
  },
  viewToolDescription:
    "Show today's ring + sectioned lists of overdue, today's pending, and completed-today tasks.",
  resolve,
  components: [
    scaffold('root', { body: 'content' }),
    column('content', [
      'ring_hero',
      'overdue_section',
      'today_section',
      'completed_section',
      'empty_msg',
    ], { spacing: 8 }),

    ...hero('ring_hero', progressRing('today_ring', pathRef('/summary/percent_complete'), 100, {
      label: pathRef('/summary/ring_label'),
      sublabel: pathRef('/summary/ring_sublabel'),
      size: 100,
    })),

    column('overdue_section', ['overdue_header', 'overdue_list'], {
      spacing: 4,
      visible: pathRef('/summary/show_overdue_section'),
    }),
    text('overdue_header', pathRef('/summary/overdue_section_label'),
      { typography: 'labelMedium' }),
    list('overdue_list', '/overdue_tasks', 'overdue_row'),
    listItem('overdue_row', pathRef('$.title'), {
      supporting: pathRef('$.due_label'),
    }),

    column('today_section', ['today_header', 'today_list'], {
      spacing: 4,
      visible: pathRef('/summary/show_today_section'),
    }),
    text('today_header', pathRef('/summary/today_section_label'),
      { typography: 'labelMedium' }),
    list('today_list', '/today_tasks', 'today_row'),
    listItem('today_row', pathRef('$.title')),

    column('completed_section', ['completed_header', 'completed_list'], {
      spacing: 4,
      visible: pathRef('/summary/show_completed_section'),
    }),
    text('completed_header', pathRef('/summary/completed_section_label'),
      { typography: 'labelMedium' }),
    list('completed_list', '/completed_today_tasks', 'completed_row'),
    listItem('completed_row', pathRef('$.title')),
    ...emptyState('empty_msg', 'All clear today', {
      visible: pathRef('/summary/show_watch_empty'),
    }),
  ],
})
