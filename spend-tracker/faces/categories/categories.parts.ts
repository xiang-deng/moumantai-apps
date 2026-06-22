import {
  text, column, row, card, box, list, progressBar, pathRef,
} from 'moumantai/ui'
import type { ComponentDef } from 'moumantai/ui'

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
    }),
    card('top_card', ['top_inner_col'], { emphasis: 'elevated' }),
    column('top_inner_col', ['top_label', 'top_name', 'top_amount'], {
      spacing: 4, padding: 16,
    }),
    text('top_label', 'Top category', { typography: 'labelMedium' }),
    text('top_name', pathRef('/top/category'), { typography: 'titleLarge' }),
    text('top_amount', pathRef('/top/amount_display'), { typography: 'displayMedium' }),
    card('top_pill_overlay', ['top_pill_text'], { tone: 'accent' }),
    text('top_pill_text', '30 days', { typography: 'labelSmall' }),

    list('rows_list', '/rows', 'row_card'),
    card('row_card', ['row_inner_col']),
    column('row_inner_col', ['row_top', 'row_progress'], {
      spacing: 4,
    }),
    row('row_top', ['row_name', 'row_amount'], {
      horizontal_arrangement: 'spaceBetween',
    }),
    text('row_name', pathRef('$.category'), { typography: 'bodyLarge' }),
    text('row_amount', pathRef('$.amount_display'), { typography: 'bodyLarge' }),
    progressBar('row_progress', pathRef('$.percent_of_total'), 100),
  ]
}
