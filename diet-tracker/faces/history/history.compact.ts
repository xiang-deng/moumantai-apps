import { defineFace } from 'moumantai'
import { scaffold, column, list } from 'moumantai/ui'
import { resolve } from './history.resolve.js'
import { historyItemTemplates } from './history.parts.js'

/**
 * Compact (watch): scrolling list of the last 7 days. The resolver always
 * returns exactly 7 rows (zeros for unlogged days), so no empty-state guard
 * is needed — zero totals communicate "nothing logged."
 */
export default defineFace({
  id: 'history',
  label: 'Last 7 days',
  position: 1,
  kind: 'compact',
  viewToolDescription: 'Show the past 7 days of calorie totals.',
  resolve,
  components: [
    scaffold('root', { body: 'content' }),
    column('content', ['history_list'], { spacing: 4 }),
    list('history_list', '/days', 'day_row'),
    ...historyItemTemplates(),
  ],
})
