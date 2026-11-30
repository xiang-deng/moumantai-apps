import { defineFace } from '@moumantai/app'
import { scaffold, topBar, column, emptyState, pathRef } from '@moumantai/app/ui'
import { resolve } from './categories.resolve.ts'
import { categoriesBody } from './categories.parts.ts'

/** Expanded variant: phone. Hero "Top category" card + per-category list + empty state. */
export default defineFace({
  id: 'categories',
  label: 'Categories',
  position: 1,
  kind: 'expanded',
  viewToolDescription: 'Show spend grouped by category.',
  resolve,
  components: [
    scaffold('root', { body: 'content', top_bar: 'top' }),
    topBar('top', 'Categories'),
    column('content', ['top_box', 'rows_list', 'empty_msg'], { spacing: 12, padding: 16 }),
    ...categoriesBody(),
    ...emptyState('empty_msg', 'No expenses in the last 30 days', {
      visible: pathRef('/is_empty'),
    }),
  ],
})
