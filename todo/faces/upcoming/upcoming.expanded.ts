import { defineFace } from '@moumantai/app'
import {
  scaffold, topBar, column, chip, text, emptyState,
  pathRef, invokeTool,
} from '@moumantai/app/ui'
import { resolve } from './upcoming.resolve.ts'
import { upcomingCardRowTemplate, upcomingChipRail } from './upcoming.parts.ts'

/**
 * Phone variant: TopBar + Add-task chip + filter chip rail + range header
 * + day-grouped outlined-card rows. Each row carries `show_day_header` so
 * a single list template renders both day-header rows and bare rows.
 *
 * Top-of-column chip rather than `scaffold.fab` — the framework renders a
 * chat FAB at the bottom-right that overlaps any app-side FAB.
 */
export default defineFace({
  id: 'upcoming',
  label: 'Upcoming',
  position: 1,
  kind: 'expanded',
  params: {
    priority_filter: { type: 'string', description: "'all' or 'high'." },
    range_days: { type: 'number', description: '7, 14, or 30. Default 7.' },
  },
  viewToolDescription:
    "Show the next N days of scheduled tasks, day-grouped. Pass priority_filter='high' or range_days=14|30.",
  resolve,
  components: [
    scaffold('root', { body: 'content', top_bar: 'top' }),
    topBar('top', 'Upcoming'),
    column('content', ['add_task_chip', 'chip_rail', 'headline', 'upcoming_list', 'empty_msg'], {
      spacing: 16,
      padding: 16,
    }),
    chip('add_task_chip', 'Add task', {
      icon: 'add',
      tone: 'accent',
      action: invokeTool('add_task', undefined, {
        askAgent: 'What task should I add? You can include priority (low/medium/high) and a due date.',
      }),
    }),
    ...upcomingChipRail(),
    text('headline', pathRef('/summary/headline'), { typography: 'titleMedium' }),
    ...upcomingCardRowTemplate(),
    ...emptyState('empty_msg', 'Nothing scheduled in this window', {
      visible: pathRef('/summary/is_empty'),
    }),
  ],
})
