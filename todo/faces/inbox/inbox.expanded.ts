import { defineFace } from '@moumantai/app'
import {
  scaffold, topBar, column, chip, text, emptyState,
  pathRef, invokeTool,
} from '@moumantai/app/ui'
import { resolve } from './inbox.resolve.ts'
import { inboxCardRowTemplate, inboxChipRail } from './inbox.parts.ts'

/**
 * Phone variant: TopBar + Add-task chip + filter chip rail + headline +
 * hint + outlined-card rows.
 *
 * Top-of-column chip rather than `scaffold.fab` — the framework renders a
 * chat FAB at the bottom-right that overlaps any app-side FAB.
 */
export default defineFace({
  id: 'inbox',
  label: 'Inbox',
  position: 2,
  kind: 'expanded',
  params: {
    priority_filter: { type: 'string', description: "'all' or 'high'." },
    sort: { type: 'string', description: "'priority' (default) or 'newest'." },
  },
  viewToolDescription:
    'Show all unscheduled tasks. Pass priority_filter=high or sort=newest to steer.',
  resolve,
  components: [
    scaffold('root', { body: 'content', top_bar: 'top' }),
    topBar('top', 'Inbox'),
    column('content', ['add_task_chip', 'chip_rail', 'headline', 'hint', 'inbox_list', 'empty_msg'], {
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
    ...inboxChipRail(),
    text('headline', pathRef('/summary/headline'), { typography: 'titleMedium' }),
    text('hint', pathRef('/summary/hint'), { typography: 'bodySmall' }),
    ...inboxCardRowTemplate(),
    ...emptyState('empty_msg', 'Inbox empty', {
      visible: pathRef('/summary/is_empty'),
    }),
  ],
})
