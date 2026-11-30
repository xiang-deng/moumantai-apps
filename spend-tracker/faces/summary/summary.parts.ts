import { defineWidget } from '@moumantai/app'
import { card, column, text, list, listItem, pathRef } from '@moumantai/app/ui'

/**
 * Shared body for the summary face. Implemented as a `defineWidget` so
 * every internal id is namespaced under `${instanceId}__`.
 */
export const summaryBody = defineWidget<Record<string, never>>({
  id: 'summaryBody',
  build: (scope) => [
    card(scope.id('hero_card'), [scope.id('hero_col')], { emphasis: 'elevated' }),
    column(scope.id('hero_col'), [scope.id('total_label'), scope.id('total_value'), scope.id('total_sub')], {
      spacing: 4,
      padding: 16,
    }),
    text(scope.id('total_label'), 'Total Spent', { typography: 'labelMedium' }),
    text(scope.id('total_value'), pathRef('/summary/total'), { typography: 'displayLarge' }),
    text(scope.id('total_sub'), pathRef('/summary/subtitle'), { typography: 'bodySmall' }),
    list(scope.id('recent_list'), '/recent_expenses', scope.id('expense_item')),
    listItem(scope.id('expense_item'), pathRef('$.description'), {
      supporting: pathRef('$.supporting_display'),
      trailing_content: scope.id('expense_amount'),
    }),
    text(scope.id('expense_amount'), pathRef('$.amount_display'), { typography: 'titleMedium' }),
  ],
})
