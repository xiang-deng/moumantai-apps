import {
  text, list, card, row, column, checkBox, chip,
  pathRef, invokeTool,
} from '@moumantai/app/ui'
import type { ComponentDef } from '@moumantai/app/ui'

/**
 * Phone row template for Inbox — card with leading checkbox, title +
 * priority_label supporting line, trailing priority chip. The checkbox is
 * the unambiguous completion affordance; rescheduling is a chat action
 * ("schedule this for tomorrow").
 */
export function inboxCardRowTemplate(): ComponentDef[] {
  return [
    list('inbox_list', '/tasks', 'inbox_row'),
    card('inbox_row', ['inbox_row_inner']),
    row('inbox_row_inner', ['inbox_check', 'inbox_col', 'inbox_chip'], {
      vertical_alignment: 'center',
      spacing: 12,
    }),
    checkBox('inbox_check', undefined, false, {
      action: invokeTool('complete_task', { id: pathRef('$.id') }),
    }),
    column('inbox_col', ['inbox_title', 'inbox_sub'], { spacing: 2, weight: 1 }),
    text('inbox_title', pathRef('$.title'), { typography: 'bodyLarge' }),
    text('inbox_sub', pathRef('$.priority_label'), { typography: 'labelSmall' }),
    chip('inbox_chip', pathRef('$.priority_chip_label'), {
      selected: pathRef('$.priority_is_high'),
      visible: pathRef('$.show_priority_chip'),
    }),
  ]
}

export function inboxChipRail(): ComponentDef[] {
  return [
    row('chip_rail', ['chip_all', 'chip_high', 'chip_priority', 'chip_newest'], {
      spacing: 8,
    }),
    chip('chip_all', 'All', {
      selected: pathRef('/summary/filter_all_selected'),
      action: invokeTool('view_inbox', { priority_filter: 'all' }),
    }),
    chip('chip_high', 'High', {
      selected: pathRef('/summary/filter_high_selected'),
      action: invokeTool('view_inbox', { priority_filter: 'high' }),
    }),
    chip('chip_priority', 'Priority', {
      selected: pathRef('/summary/sort_priority_selected'),
      action: invokeTool('view_inbox', { sort: 'priority' }),
    }),
    chip('chip_newest', 'Newest', {
      selected: pathRef('/summary/sort_newest_selected'),
      action: invokeTool('view_inbox', { sort: 'newest' }),
    }),
  ]
}
