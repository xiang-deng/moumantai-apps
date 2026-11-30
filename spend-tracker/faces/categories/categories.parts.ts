import {
  text, column, row, card, box, list, progressBar, pathRef,
} from '@moumantai/app/ui'
import type { ComponentDef } from '@moumantai/app/ui'

/**
 * Phone body for the categories face: elevated hero card (top category +
 * "30 days" accent pill) + filled-card rows with a per-category progress bar.
 *
 * The compact face skips this widget and renders plain listItem rows — Box
 * and progressBar are stripped on HMI and crowd a watch screen.
 */
export function categoriesBody(): ComponentDef[] {
  return [
    box('top_box', ['top_card', 'top_pill_overlay'], {
      child_alignment: ['topStart', 'topEnd'],
      visible: pathRef('/has_data'),
    }),
    card('top_card', ['top_inner_col'], { emphasis: 'elevated' }),
    column('top_inner_col', ['top_label', 'top_name', 'top_amount', 'top_subtitle'], {
      spacing: 4,
      padding: 16,
    }),
    text('top_label', 'Top category', { typography: 'labelMedium' }),
    text('top_name', pathRef('/top/category'), { typography: 'titleLarge' }),
    text('top_amount', pathRef('/top/amount_display'), { typography: 'displayMedium' }),
    text('top_subtitle', pathRef('/top/subtitle'), { typography: 'bodySmall' }),
    card('top_pill_overlay', ['top_pill_text'], { tone: 'accent' }),
    text('top_pill_text', '30 days', { typography: 'labelSmall' }),

    list('rows_list', '/rows', 'row_card'),
    card('row_card', ['row_inner_col']),
    column('row_inner_col', ['row_top', 'row_detail', 'row_progress'], {
      spacing: 4,
      padding: 12,
    }),
    row('row_top', ['row_name', 'row_amount'], {
      horizontal_arrangement: 'spaceBetween',
    }),
    text('row_name', pathRef('$.category'), { typography: 'titleMedium' }),
    text('row_amount', pathRef('$.amount_display'), { typography: 'titleMedium' }),
    text('row_detail', pathRef('$.detail_display'), { typography: 'bodySmall' }),
    progressBar('row_progress', pathRef('$.percent_of_total'), 100),
  ]
}
