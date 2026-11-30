/**
 * Shared body components for the Pane (detail) face.
 *
 *   `paneBody()` — expanded. Header row + multi-line viewport text +
 *   empty-state card.
 *
 *   `paneCompactBody()` — compact (watch). Thin header + multi-line
 *   viewport_text_compact (resolver-trimmed to ~6 lines).
 *
 * Viewport renders as a single multi-line `text(...)`. Android and Wear
 * Compose `Text` preserve `\n` natively. Web's `<span>` collapses newlines;
 * that platform is out of scope for this app.
 */

import {
  text, column, row, card, chip,
  pathRef,
} from '@moumantai/app/ui'
import type { ComponentDef } from '@moumantai/app/ui'

// ---------------------------------------------------------------------------
// Expanded body (phone/tablet)
// ---------------------------------------------------------------------------

export function paneBody(): ComponentDef[] {
  return [
    // Header: status pill + (command + cwd stacked) + runtime.
    row('header_row', ['h_pill', 'h_title_block', 'h_runtime'], {
      spacing: 8,
      vertical_alignment: 'center',
    }),
    chip('h_pill',    pathRef('/status_pill')),
    column('h_title_block', ['h_command', 'h_cwd'], { spacing: 2, weight: 1 }),
    text('h_command', pathRef('/command'),         { typography: 'titleMedium' }),
    text('h_cwd',     pathRef('/cwd'),             { typography: 'labelSmall' }),
    text('h_runtime', pathRef('/runtime_or_exit'), { typography: 'labelSmall', text_align: 'end' }),

    text('viewport_text', pathRef('/viewport_text'), { typography: 'labelSmall' }),

    // Empty state for stale-key or closed-pane.
    card('empty_card', ['empty_inner'], {
      visible: pathRef('/empty/shown'),
    }),
    column('empty_inner', ['empty_msg'], { spacing: 4, padding: 16 }),
    text('empty_msg', pathRef('/empty/message'), { typography: 'bodyMedium' }),
  ]
}

// ---------------------------------------------------------------------------
// Compact body (watch)
// ---------------------------------------------------------------------------

export function paneCompactBody(): ComponentDef[] {
  return [
    row('header_row', ['c_dot', 'c_command'], {
      spacing: 6,
      vertical_alignment: 'center',
    }),
    text('c_dot',     pathRef('/status_dot'), { typography: 'titleMedium' }),
    text('c_command', pathRef('/command'),    { typography: 'titleSmall', weight: 1 }),

    // Compact viewport — last ~6 lines, single multi-line text.
    text('viewport_text_compact', pathRef('/viewport_text_compact'), {
      typography: 'labelSmall',
    }),

    text('empty_compact', pathRef('/empty/message'), {
      typography: 'bodySmall',
      visible: pathRef('/empty/shown'),
    }),
  ]
}
