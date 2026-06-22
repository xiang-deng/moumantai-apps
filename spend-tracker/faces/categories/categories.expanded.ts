import { defineFace } from 'moumantai'
import { scaffold, topBar, column } from 'moumantai/ui'
import { resolve } from './categories.resolve.js'
import { categoriesBody } from './categories.parts.js'

/** Expanded variant: phone. Hero "Top category" card + per-category list. */
export default defineFace({
  id: 'categories',
  label: 'Categories',
  position: 1,
  kind: 'expanded',
  viewToolDescription: 'Show spend grouped by category, with a hero card for the top category.',
  resolve,
  components: [
    scaffold('root', { body: 'content', top_bar: 'top' }),
    topBar('top', 'Categories'),
    column('content', ['top_box', 'rows_list'], { spacing: 12, padding: 16 }),
    ...categoriesBody(),
  ],
})
