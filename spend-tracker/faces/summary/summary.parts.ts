import { defineWidget } from 'moumantai'
import { text, list, listItem, pathRef } from 'moumantai/ui'

/**
 * Shared body for the summary face. Implemented as a `defineWidget` so
 * every internal id is namespaced under `${instanceId}__`.
 */
export const summaryBody = defineWidget<{}>({
  id: 'summaryBody',
  build: (scope) => [
    text(scope.id('total_label'), 'Total Spent', { typography: 'labelMedium' }),
    text(scope.id('total_value'), pathRef('/summary/total'), { typography: 'displayLarge' }),
    list(scope.id('recent_list'), '/recent_expenses', scope.id('expense_item')),
    listItem(scope.id('expense_item'), pathRef('$.description'), {
      supporting: pathRef('$.category'),
      trailing_content: scope.id('expense_amount'),
    }),
    text(scope.id('expense_amount'), pathRef('$.amount_display')),
  ],
})
