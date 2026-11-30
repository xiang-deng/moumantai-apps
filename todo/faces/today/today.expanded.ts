import { defineFace } from '@moumantai/app'
import {
  scaffold, topBar, column, chip, text,
  pathRef, invokeTool,
  sectionHeader,
} from '@moumantai/app/ui'
import { resolve } from './today.resolve.ts'
import {
  todayStatLine, todayCelebration, todayCardRowTemplate,
  todayChipRail,
} from './today.parts.ts'

/**
 * Phone variant: Add-task chip → filter chip rail → date title + stat line
 * (or celebration) → Overdue / Today / Completed-today sections.
 *
 * State × time rule (see references/ux.md): pending sections anchor on plan
 * date (`due_date`); Logbook anchors on activity date (`completed_at`). Both
 * are always visible — no toggle.
 */
export default defineFace({
  id: 'today',
  label: 'Today',
  position: 0,
  kind: 'expanded',
  params: {
    priority_filter: {
      type: 'string',
      description: "'all' (default) or 'high'. Filters pending sections only — Logbook is unfiltered.",
    },
  },
  viewToolDescription:
    "Show today's pending sections (Overdue + Today) and the Logbook of tasks completed today. Pass priority_filter='high' to filter pending.",
  resolve,
  components: [
    scaffold('root', { body: 'content', top_bar: 'top' }),
    topBar('top', 'Today'),
    column(
      'content',
      [
        'add_task_chip',
        'chip_rail',
        'date_title',
        'stat_line',
        'celebration',
        'overdue_section_header',
        'overdue_list',
        'today_section_header',
        'today_list',
        'completed_section_header',
        'completed_list',
      ],
      { spacing: 16, padding: 16 },
    ),
    chip('add_task_chip', 'Add task', {
      icon: 'add',
      tone: 'accent',
      action: invokeTool('add_task', undefined, {
        askAgent: 'What task should I add? You can include priority (low/medium/high) and a due date.',
      }),
    }),
    ...todayChipRail(),
    text('date_title', pathRef('/summary/weekday_date_label'), { typography: 'titleMedium' }),
    ...todayStatLine(),
    ...todayCelebration(),
    ...sectionHeader('overdue_section_header', pathRef('/summary/overdue_section_label'),
      { visible: pathRef('/summary/show_overdue_section') }),
    ...todayCardRowTemplate('overdue', '/overdue_tasks'),
    ...sectionHeader('today_section_header', pathRef('/summary/today_section_label'),
      { visible: pathRef('/summary/show_today_section') }),
    ...todayCardRowTemplate('today', '/today_tasks'),
    ...sectionHeader('completed_section_header', pathRef('/summary/completed_section_label'),
      { visible: pathRef('/summary/show_completed_section') }),
    ...todayCardRowTemplate('completed', '/completed_today_tasks', /* isLogbook */ true),
  ],
})
