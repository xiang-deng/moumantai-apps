import {
  text, list, card, row, column, checkBox, chip,
  pathRef, invokeTool,
} from '@moumantai/app/ui'
import type { ComponentDef } from '@moumantai/app/ui'

/**
 * Phone-only stat line: "3 to do · 1 overdue · 2 done today".
 *
 * Each span and its adjacent separator are independently visibility-gated
 * so zero-count spans collapse without leaving orphan bullets. The resolver
 * pre-computes `show_stat_sep_*` flags for this.
 */
export function todayStatLine(): ComponentDef[] {
  return [
    row('stat_line', [
      'stat_pending', 'stat_sep_1', 'stat_overdue', 'stat_sep_2', 'stat_done',
    ], {
      spacing: 6,
      vertical_alignment: 'center',
      horizontal_arrangement: 'center',
      visible: pathRef('/summary/show_stat_line'),
    }),
    text('stat_pending', pathRef('/summary/stat_pending_text'), {
      typography: 'titleMedium',
      visible: pathRef('/summary/show_stat_pending'),
    }),
    text('stat_sep_1', '·', {
      typography: 'titleMedium',
      visible: pathRef('/summary/show_stat_sep_1'),
    }),
    text('stat_overdue', pathRef('/summary/stat_overdue_text'), {
      typography: 'titleMedium',
      visible: pathRef('/summary/show_stat_overdue'),
    }),
    text('stat_sep_2', '·', {
      typography: 'titleMedium',
      visible: pathRef('/summary/show_stat_sep_2'),
    }),
    text('stat_done', pathRef('/summary/stat_done_text'), {
      typography: 'titleMedium',
      visible: pathRef('/summary/show_stat_done'),
    }),
  ]
}

/**
 * Phone-only empty-state celebration. Replaces the stat line when pending=0.
 * Second text is gated by `show_celebration_done` (hidden when no completions).
 */
export function todayCelebration(): ComponentDef[] {
  return [
    column('celebration', ['celebration_headline', 'celebration_done'], {
      spacing: 4,
      visible: pathRef('/summary/show_celebration'),
    }),
    text('celebration_headline', pathRef('/summary/celebration_headline'), {
      typography: 'titleLarge',
    }),
    text('celebration_done', pathRef('/summary/celebration_done_text'), {
      typography: 'bodyMedium',
      visible: pathRef('/summary/show_celebration_done'),
    }),
  ]
}

/**
 * Phone row template — outlined card with leading checkbox, title +
 * supporting line, trailing priority chip.
 *
 * `isLogbook=true` renders a checked checkbox wired to `uncomplete_task`
 * (undo affordance for the Logbook section).
 */
export function todayCardRowTemplate(
  idPrefix: string,
  dataPath: string,
  isLogbook = false,
): ComponentDef[] {
  const id = (s: string) => `${idPrefix}_${s}`
  const checkedValue = isLogbook ? true : false
  const tapTool = isLogbook ? 'uncomplete_task' : 'complete_task'
  return [
    list(id('list'), dataPath, id('row')),
    card(id('row'), [id('row_inner')]),
    row(id('row_inner'), [id('check'), id('col'), id('chip')], {
      vertical_alignment: 'center',
      spacing: 12,
    }),
    checkBox(id('check'), undefined, checkedValue, {
      action: invokeTool(tapTool, { id: pathRef('$.id') }),
    }),
    column(id('col'), [id('title'), id('sub')], { spacing: 2, weight: 1 }),
    text(id('title'), pathRef('$.title'), { typography: 'bodyLarge' }),
    text(id('sub'), pathRef('$.due_label'), {
      typography: 'labelSmall',
      visible: pathRef('$.has_due_label'),
    }),
    chip(id('chip'), pathRef('$.priority_chip_label'), {
      selected: pathRef('$.priority_is_high'),
      visible: pathRef('$.show_priority_chip'),
    }),
  ]
}

/**
 * Filter chip rail for Today. No "Show done" chip: the Logbook is always
 * visible when there are completions, so a toggle would be redundant.
 */
export function todayChipRail(): ComponentDef[] {
  return [
    row('chip_rail', ['chip_all', 'chip_high'], { spacing: 8 }),
    chip('chip_all', 'All', {
      selected: pathRef('/summary/filter_all_selected'),
      action: invokeTool('view_today', { priority_filter: 'all' }),
    }),
    chip('chip_high', 'High', {
      selected: pathRef('/summary/filter_high_selected'),
      action: invokeTool('view_today', { priority_filter: 'high' }),
    }),
  ]
}
