import { defineFace } from 'moumantai'
import { scaffold, column, list, listItem, emptyState, pathRef } from 'moumantai/ui'
import { resolve } from './categories.resolve.js'

/** Compact (watch + HMI): plain list rows — no hero box. The resolver
 * places the top category in `/top`, not `/rows`, so the compact list
 * starts from the second category. */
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
    list('cat_list', '/rows', 'cat_row'),
    listItem('cat_row', pathRef('$.category'), {
      supporting: pathRef('$.amount_display'),
    }),
    ...emptyState('empty_msg', 'No expenses yet', { visible: pathRef('/is_empty') }),
  ],
})
