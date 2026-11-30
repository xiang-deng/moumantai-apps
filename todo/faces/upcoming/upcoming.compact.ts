import { defineFace } from '@moumantai/app'
import {
  scaffold, column, list, listItem, pathRef, invokeTool,
  sectionHeader, emptyState,
} from '@moumantai/app/ui'
import { resolve } from './upcoming.resolve.ts'

// Watch list face: pending tasks in the upcoming window, with a date-range
// header pinned at the top so the user knows the slice without a TopBar.
export default defineFace({
  id: 'upcoming',
  label: 'Upcoming',
  position: 1,
  kind: 'compact',
  params: {
    priority_filter: { type: 'string', description: "'all' or 'high'." },
    range_days: { type: 'number', description: '7, 14, or 30.' },
  },
  viewToolDescription:
    'Show tasks scheduled in the next 7 days, ordered by date then priority.',
  resolve,
  components: [
    scaffold('root', { body: 'content' }),
    column('content', ['range_hdr', 'upcoming_list', 'empty_msg'], { spacing: 8 }),
    ...sectionHeader('range_hdr', pathRef('/summary/range_label')),
    list('upcoming_list', '/tasks', 'upcoming_row'),
    listItem('upcoming_row', pathRef('$.title'), {
      supporting: pathRef('$.day_label'),
      leading_icon: pathRef('$.priority_icon'),
      action: invokeTool('complete_task', { id: pathRef('$.id') }),
    }),
    ...emptyState('empty_msg', 'Nothing scheduled', {
      visible: pathRef('/summary/is_empty'),
    }),
  ],
})
