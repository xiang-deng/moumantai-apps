import { defineFace } from 'moumantai'
import { scaffold, topBar, column, list } from 'moumantai/ui'
import { resolve } from './history.resolve.js'
import { historyItemTemplates } from './history.parts.js'

/** Expanded variant: phone. TopBar "Last 7 days"; scrolling list of 7 days. */
export default defineFace({
  id: 'history',
  label: 'Last 7 days',
  position: 1,
  kind: 'expanded',
  viewToolDescription: 'Show the past 7 days of calorie totals as a scrollable list.',
  resolve,
  components: [
    scaffold('root', { body: 'content', top_bar: 'top' }),
    topBar('top', 'Last 7 days'),
    column('content', ['days_list'], { spacing: 8, padding: 16 }),
    list('days_list', '/days', 'day_row'),
    ...historyItemTemplates(),
  ],
})
