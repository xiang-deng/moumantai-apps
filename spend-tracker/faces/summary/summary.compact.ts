import { defineFace } from '@moumantai/app'
import { scaffold, column, kpi, list, listItem, emptyState, chip, invokeTool, pathRef } from '@moumantai/app/ui'
import { resolve, summaryParams, summaryViewToolDescription } from './summary.resolve.ts'

/** Compact (watch + HMI): KPI at top, recent-tx list below. No TopBar. */
export default defineFace({
  id: 'summary',
  label: 'Summary',
  position: 0,
  kind: 'compact',
  params: summaryParams,
  viewToolDescription: summaryViewToolDescription,
  resolve,
  components: [
    scaffold('root', { body: 'content' }),
    column('content', ['add_chip', 'total_kpi', 'recent_list', 'empty_msg'], { spacing: 12 }),
    // Same component id and action as the expanded variant: component id IS
    // the tap identity on the wire, so the primary action resolves the same
    // way whichever size class a device is rendering.
    chip('add_chip', 'Add', { icon: 'add', action: invokeTool('add_expense'), tone: 'accent' }),
    ...kpi('total_kpi', pathRef('/summary/total'), 'spent this month'),
    list('recent_list', '/recent_expenses', 'tx_row'),
    listItem('tx_row', pathRef('$.description'), {
      supporting: pathRef('$.compact_supporting'),
    }),
    ...emptyState('empty_msg', 'No expenses yet', { visible: pathRef('/is_empty') }),
  ],
})
