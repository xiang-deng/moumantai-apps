import { defineFace } from '@moumantai/app'
import { scaffold, topBar, column, card, text, list, pathRef } from '@moumantai/app/ui'
import { resolve } from './history.resolve.ts'
import { historyItemTemplates } from './history.parts.ts'

/** Expanded variant: phone. TopBar "Last 7 days"; 7-day average card + scrolling list of 7 days. */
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
    column('content', ['avg_card', 'days_list'], { spacing: 12, padding: 16 }),
    card('avg_card', ['avg_col'], { emphasis: 'elevated' }),
    column('avg_col', ['avg_text'], { padding: 12 }),
    text('avg_text', pathRef('/range/avg_display'), { typography: 'titleMedium' }),
    list('days_list', '/days', 'day_row'),
    ...historyItemTemplates(),
  ],
})
