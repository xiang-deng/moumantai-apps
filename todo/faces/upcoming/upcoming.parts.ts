import {
  text, list, card, row, column, checkBox, chip,
  pathRef, invokeTool,
} from '@moumantai/app/ui'
import type { ComponentDef } from '@moumantai/app/ui'

/**
 * Phone row template for Upcoming. Each row is a small column whose first
 * child is a day header `text` gated by `visible: $.show_day_header` —
 * so the same template renders both "first row of a day" (header above
 * the card) and "subsequent rows" (just the card). Avoids nested lists.
 */
export function upcomingCardRowTemplate(): ComponentDef[] {
  return [
    list('upcoming_list', '/tasks', 'upcoming_row'),
    column('upcoming_row', ['upcoming_day_header', 'upcoming_row_card'], { spacing: 8 }),
    text('upcoming_day_header', pathRef('$.day_header_label'), {
      typography: 'titleSmall',
      visible: pathRef('$.show_day_header'),
      padding: { top: 8 },
    }),
    card('upcoming_row_card', ['upcoming_row_inner']),
    row('upcoming_row_inner', ['upcoming_check', 'upcoming_col', 'upcoming_chip'], {
      vertical_alignment: 'center',
      spacing: 12,
    }),
    checkBox('upcoming_check', undefined, false, {
      action: invokeTool('complete_task', { id: pathRef('$.id') }),
    }),
    column('upcoming_col', ['upcoming_title'], { spacing: 2, weight: 1 }),
    text('upcoming_title', pathRef('$.title'), { typography: 'bodyLarge' }),
    chip('upcoming_chip', pathRef('$.priority_chip_label'), {
      selected: pathRef('$.priority_is_high'),
      visible: pathRef('$.show_priority_chip'),
    }),
  ]
}

export function upcomingChipRail(): ComponentDef[] {
  return [
    row('chip_rail', ['chip_all', 'chip_high', 'chip_7', 'chip_14', 'chip_30'], {
      spacing: 8,
    }),
    chip('chip_all', 'All', {
      selected: pathRef('/summary/filter_all_selected'),
      action: invokeTool('view_upcoming', { priority_filter: 'all' }),
    }),
    chip('chip_high', 'High', {
      selected: pathRef('/summary/filter_high_selected'),
      action: invokeTool('view_upcoming', { priority_filter: 'high' }),
    }),
    chip('chip_7', '7 days', {
      selected: pathRef('/summary/range_7_selected'),
      action: invokeTool('view_upcoming', { range_days: 7 }),
    }),
    chip('chip_14', '14 days', {
      selected: pathRef('/summary/range_14_selected'),
      action: invokeTool('view_upcoming', { range_days: 14 }),
    }),
    chip('chip_30', '30 days', {
      selected: pathRef('/summary/range_30_selected'),
      action: invokeTool('view_upcoming', { range_days: 30 }),
    }),
  ]
}
