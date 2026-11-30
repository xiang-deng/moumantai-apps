import { defineFace } from '@moumantai/app'
import { scaffold, column, list, listItem, pathRef, invokeTool, emptyState } from '@moumantai/app/ui'
import { resolve } from './inbox.resolve.ts'

// Watch list face: list of unscheduled tasks. Bare listItem rows
// (title + priority_label supporting). No section headers — flat queue.
export default defineFace({
  id: 'inbox',
  label: 'Inbox',
  position: 2,
  kind: 'compact',
  params: {
    priority_filter: { type: 'string', description: "'all' or 'high'." },
    sort: { type: 'string', description: "'priority' or 'newest'." },
  },
  viewToolDescription:
    'Show unscheduled tasks (no due date) — the "ideas to schedule later" pile.',
  resolve,
  components: [
    scaffold('root', { body: 'content' }),
    column('content', ['inbox_list', 'empty_msg'], { spacing: 8 }),
    list('inbox_list', '/tasks', 'inbox_row'),
    listItem('inbox_row', pathRef('$.title'), {
      supporting: pathRef('$.priority_label'),
      leading_icon: pathRef('$.priority_icon'),
      action: invokeTool('complete_task', { id: pathRef('$.id') }),
    }),
    ...emptyState('empty_msg', 'Inbox empty', {
      visible: pathRef('/summary/is_empty'),
    }),
  ],
})
