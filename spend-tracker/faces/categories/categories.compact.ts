import { defineFace } from '@moumantai/app'
import { scaffold, column, list, listItem, emptyState, pathRef } from '@moumantai/app/ui'
import { resolve } from './categories.resolve.ts'

/** Compact (watch + HMI): plain list rows for ALL categories (including #1)
 * with dollar total and percentage share. */
export default defineFace({
  id: 'categories',
  label: 'Categories',
  position: 1,
  kind: 'compact',
  viewToolDescription: 'Show spend grouped by category.',
  resolve,
  components: [
    scaffold('root', { body: 'content' }),
    column('content', ['cat_list', 'empty_msg'], { spacing: 4 }),
    list('cat_list', '/all_rows', 'cat_row'),
    listItem('cat_row', pathRef('$.category'), {
      supporting: pathRef('$.supporting_display'),
    }),
    ...emptyState('empty_msg', 'No expenses yet', { visible: pathRef('/is_empty') }),
  ],
})
