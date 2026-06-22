/**
 * Pane (detail) face resolver.
 *
 * Single-row lookup by `pane_key`. Returns viewport split into per-line
 * arrays (proportional-font line-by-line rendering — see Monospace
 * constraint in the plan).
 *
 * Stale-key handling: if no row found (pane closed since the user followed
 * an old link), return an empty-state shape so the face can render the
 * "Pane closed" message.
 */

import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { eq } from 'drizzle-orm'

import { cache_panes } from '../../schema.js'
import {
  assignSection, formatRuntimeOrExit,
  STATUS_DOT, STATUS_PILL,
} from '../../lib/status.js'
import { deriveHeader, ellipsizeHead, ellipsizeTail } from '../../lib/command-display.js'

export type PaneParams = {
  pane_key?: string
}

function staleState(message: string) {
  return {
    title: 'Pane closed',
    status_pill: '',
    status_dot: '',
    command: '',
    cwd: '',
    runtime_or_exit: '',
    viewport_text: '',
    viewport_text_compact: '',
    empty: { shown: true, message },
  }
}

/**
 * Trim entirely-blank leading + trailing lines so the rendered paragraph
 * starts and ends with real content.
 */
function trimBlankEdges(text: string): string {
  return text.replace(/^[\n\s]*\n/, '').replace(/\n[\n\s]*$/, '')
}

/** Last 6 non-blank-tail lines, joined with \n for compact watch display. */
function compactSlice(text: string): string {
  if (!text) return ''
  const lines = text.split('\n')
  // Drop trailing blank lines.
  while (lines.length > 0 && lines[lines.length - 1]!.trim().length === 0) {
    lines.pop()
  }
  return lines.slice(-6).join('\n')
}

export function resolve({
  db,
  params,
}: {
  db: BetterSQLite3Database
  params: PaneParams
  context?: Record<string, unknown>
}) {
  const pane_key = params.pane_key ?? ''
  if (!pane_key) {
    return staleState('Open this view from a pane card on the Dashboard.')
  }

  const row = db
    .select()
    .from(cache_panes)
    .where(eq(cache_panes.pane_key, pane_key))
    .get()

  if (!row) {
    return staleState(
      'This pane is no longer tracked. It may have been closed in zellij.',
    )
  }

  const nowSec = Math.floor(Date.now() / 1000)
  const section = assignSection(row, nowSec) ?? 'quiet'
  const status_pill = section === 'failed'
    ? `EXIT ${row.exit_status ?? '?'}`
    : STATUS_PILL[section]

  const commandFull = deriveHeader({
    command: row.command,
    terminal_command: row.terminal_command,
    pane_title: row.pane_title,
    cwd: row.cwd,
  })
  const command = ellipsizeHead(commandFull, 80)
  const cwd = ellipsizeTail(row.cwd ?? '', 60)
  const title = cwd ? `${command} · ${cwd}` : command

  const viewport_text = trimBlankEdges(row.viewport_text ?? '')

  return {
    title,
    status_pill,
    status_dot: STATUS_DOT[section],
    command,
    cwd,
    runtime_or_exit: formatRuntimeOrExit(
      {
        section,
        first_seen_at: row.first_seen_at,
        last_changed_at: row.last_changed_at,
        polled_at: row.polled_at,
        output_rate_per_min: row.output_rate_per_min,
        exit_status: row.exit_status,
      },
      nowSec,
    ),
    // Single multi-line strings — Compose `Text` on Android + Wear natively
    // preserves `\n` as line breaks. No list/template needed on the target
    // renderers.
    viewport_text,
    viewport_text_compact: compactSlice(viewport_text),
    empty: { shown: false, message: '' },
  }
}
