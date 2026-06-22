import { defineFace } from 'moumantai'
import { scaffold, column, kpi, list, listItem, emptyState, pathRef } from 'moumantai/ui'
import { resolve } from './summary.resolve.js'

/** Compact (watch + HMI): KPI at top, recent-tx list below. No TopBar. */
export default defineFace({
  id: 'summary',
  label: 'Summary',
  position: 0,
  kind: 'compact',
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
    scaffold('root', { body: 'content' }),
    column('content', ['total_kpi', 'recent_list', 'empty_msg'], { spacing: 12 }),
    ...kpi('total_kpi', pathRef('/summary/total'), 'spent this month'),
    list('recent_list', '/recent_expenses', 'tx_row'),
    listItem('tx_row', pathRef('$.amount_display'), {
      supporting: pathRef('$.category'),
    }),
    ...emptyState('empty_msg', 'No expenses yet', { visible: pathRef('/is_empty') }),
  ],
})
