import { defineFace } from 'moumantai'
import { scaffold, topBar, column } from 'moumantai/ui'
import { resolve } from './summary.resolve.js'
import { summaryBody } from './summary.parts.js'

/** Expanded variant: TopBar + body (phone/tablet). */
export default defineFace({
  id: 'summary',
  label: 'Summary',
  position: 0,
  kind: 'expanded',
  params: {
    month: {
      type: 'string',
      description: 'Month to summarize, format YYYY-MM (e.g. "2026-04"). Defaults to the current month.',
    },
    category: {
      type: 'string',
      description: 'Category id (e.g. "food", "transport") to filter by. Omit to include all categories.',
    },
  },
  viewToolDescription:
    'Show monthly spend summary on the Summary face. Pass `month` (YYYY-MM) to view a specific month, `category` (id) to filter by category. Omit either to use defaults (current month, all categories). Pass `{}` to reset to defaults.',
  resolve,
  components: [
    scaffold('root', { body: 'content', top_bar: 'top' }),
    topBar('top', 'Spend Tracker'),
    column('content', ['summary__total_label', 'summary__total_value', 'summary__recent_list'], { spacing: 16, padding: 16 }),
    ...summaryBody('summary', {}),
  ],
})
