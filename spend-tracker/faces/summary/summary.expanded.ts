import { defineFace } from '@moumantai/app'
import { scaffold, topBar, column, chip, emptyState, invokeTool, pathRef } from '@moumantai/app/ui'
import { resolve, summaryParams, summaryViewToolDescription } from './summary.resolve.ts'
import { summaryBody } from './summary.parts.ts'

/** Expanded variant: TopBar + elevated KPI card + recent expenses (phone/tablet/web). */
export default defineFace({
  id: 'summary',
  label: 'Summary',
  position: 0,
  kind: 'expanded',
  params: summaryParams,
  viewToolDescription: summaryViewToolDescription,
  resolve,
  components: [
    scaffold('root', { body: 'content', top_bar: 'top' }),
    topBar('top', 'Spend Tracker'),
    column('content', ['add_chip', 'summary__hero_card', 'summary__recent_list', 'empty_msg'], {
      spacing: 16,
      padding: 16,
    }),
    // Primary action at the top of the column — the framework's chat FAB owns
    // the bottom-right corner. No `askAgent`: `add_expense` declares its own
    // input schema, so a tap with nothing filled in comes back as
    // `missing_inputs` and the client raises a modal for zero tokens.
    chip('add_chip', 'Add expense', {
      icon: 'add',
      action: invokeTool('add_expense'),
      tone: 'accent',
    }),
    ...summaryBody('summary', {}),
    ...emptyState('empty_msg', 'No expenses this month', {
      visible: pathRef('/is_empty'),
    }),
  ],
})
