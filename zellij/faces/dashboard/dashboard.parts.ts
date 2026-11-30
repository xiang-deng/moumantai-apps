/**
 * Shared body components for the Dashboard face.
 *
 *   `dashboardBody()` — expanded variant. Four sectioned columns (Failed /
 *   Active / Quiet / Done); empty sections collapse via `visible`.
 *
 *   `dashboardCompactList()` — compact variant. Flat scrollable list of all
 *   panes, sorted by priority. Returns the children array.
 */

import {
  text, column, row, card, chip, icon, list,
  pathRef, invokeTool,
} from '@moumantai/app/ui'
import type { ComponentDef } from '@moumantai/app/ui'

// ---------------------------------------------------------------------------
// Expanded body (phone/tablet/web)
// ---------------------------------------------------------------------------

const SECTIONS = ['failed', 'active', 'quiet', 'done'] as const

export function dashboardBody(): ComponentDef[] {
  const components: ComponentDef[] = []

  for (const key of SECTIONS) {
    components.push(
      column(`${key}_section`, [`${key}_title`, `${key}_list`], {
        spacing: 8,
        visible: pathRef(`/sections/${key}/has`),
      }),
      text(`${key}_title`, pathRef(`/sections/${key}/title`), {
        typography: 'titleSmall',
        font_weight: 'bold',
      }),
      list(`${key}_list`, `/sections/${key}/items`, 'pane_card'),
    )
  }

  // Empty state (shown when zero panes total).
  components.push(
    text('empty_msg', pathRef('/empty/message'), {
      typography: 'bodyMedium',
      visible: pathRef('/empty/shown'),
    }),
  )

  // Pane card — vertical stack. Top row: status chip + runtime label.
  // Below: command, then cwd.
  components.push(
    card('pane_card', ['pane_card_col'], {
      action: invokeTool('view_pane', { pane_key: pathRef('$.pane_key') }),
    }),
    column('pane_card_col', ['pane_meta_row', 'pane_command', 'pane_cwd'], {
      spacing: 4,
    }),
    row('pane_meta_row', ['pane_status_chip', 'pane_status_line'], {
      spacing: 8,
      vertical_alignment: 'center',
    }),
    chip('pane_status_chip', pathRef('$.status_pill')),
    text('pane_status_line', pathRef('$.runtime_or_exit'), { typography: 'labelSmall', weight: 1, text_align: 'end' }),
    text('pane_command',     pathRef('$.command'),         { typography: 'titleMedium' }),
    text('pane_cwd',         pathRef('$.cwd'),             { typography: 'labelSmall' }),
  )

  return components
}

// ---------------------------------------------------------------------------
// Compact body (watch)
// ---------------------------------------------------------------------------

export function dashboardCompactList(): ComponentDef[] {
  return [
    list('compact_pane_list', '/all_panes_compact', 'compact_pane_card'),

    // Empty state — shown when no panes are tracked at all.
    text('compact_empty_msg', pathRef('/empty/message'), {
      typography: 'bodySmall',
      visible: pathRef('/empty/shown'),
    }),

    // Row template — tappable card, two-row vertical layout.
    card('compact_pane_card', ['compact_pane_col'], {
      action: invokeTool('view_pane', { pane_key: pathRef('$.pane_key') }),
    }),
    column('compact_pane_col', ['compact_top_row', 'compact_state'], {
      spacing: 2,
    }),
    row('compact_top_row', ['compact_icon', 'compact_cmd'], {
      spacing: 6,
      vertical_alignment: 'center',
    }),
    icon('compact_icon', pathRef('$.status_icon'), {
      size: 16,
      color: pathRef('$.status_color'),
    }),
    text('compact_cmd',   pathRef('$.command'),     { typography: 'titleSmall', weight: 1 }),
    text('compact_state', pathRef('$.state_short'), { typography: 'bodySmall' }),
  ]
}
