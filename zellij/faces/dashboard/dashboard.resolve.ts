/**
 * Dashboard face resolver.
 *
 * Reads cache_panes, sections panes by observable status, computes the
 * compact-hero pick and the summary line. Pure DB read — never calls zellij
 * (the refresh task does that, per CLAUDE.md Rule 2).
 *
 * No params: the dashboard is fully data-driven; the agent doesn't steer
 * the view, the framework auto-refreshes after each `refresh_panes` tick.
 */

import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { asc } from 'drizzle-orm'

import { cache_panes } from '../../schema.js'
import {
  assignSection, formatRuntimeOrExit, STATUS_PILL, STATUS_ICON, STATUS_COLOR, SECTION_TITLE,
  type Section,
} from '../../lib/status.js'
import { deriveHeader, ellipsizeHead, ellipsizeTail } from '../../lib/command-display.js'

/** Max chars before ellipsis. Tuned so most card content fits on one visual line at typical phone/web widths. */
const COMMAND_MAX = 50
const CWD_MAX = 50

export interface PaneCard {
  pane_key: string
  status_pill: string         // 'RUNNING' | 'QUIET' | 'EXIT 4' | 'DONE'
  command: string
  cwd: string
  runtime_or_exit: string
}

/** Compact-list row for the watch face — every pane shown, sorted by priority. */
export interface CompactRow {
  pane_key: string
  status_icon: string  // Material icon name (cancel / play_arrow / pause / check_circle)
  status_color: string // Theme token (error / primary / onSurfaceVariant / tertiary)
  command: string
  state_short: string  // same content as runtime_or_exit but kept on its own line
}

interface SectionView {
  has: boolean
  title: string
  items: PaneCard[]
}

/** Section sort priority for the compact list (lower = earlier). */
const PRIORITY: Record<'failed' | 'active' | 'quiet' | 'done', number> = {
  failed: 0,
  active: 1,
  quiet: 2,
  done: 3,
}

export function resolve({
  db,
}: {
  db: BetterSQLite3Database
  params?: Record<string, unknown>
  context?: Record<string, unknown>
}) {
  const nowSec = Math.floor(Date.now() / 1000)

  const rows = db
    .select()
    .from(cache_panes)
    .orderBy(asc(cache_panes.session_name), asc(cache_panes.pane_id))
    .all()

  const buckets: Record<Section, PaneCard[]> = {
    failed: [], active: [], quiet: [], done: [],
  }
  // Flat priority-sorted list for the compact (watch) face. Built in the
  // same pass so we only iterate `rows` once.
  const compactRows: Array<{ row: CompactRow; priority: number }> = []

  for (const row of rows) {
    const section = assignSection(row, nowSec)
    if (!section) continue
    const status_pill = section === 'failed'
      ? `EXIT ${row.exit_status ?? '?'}`
      : STATUS_PILL[section]
    const status_icon = STATUS_ICON[section]
    const status_color = STATUS_COLOR[section]
    const commandFull = deriveHeader({
      command: row.command,
      terminal_command: row.terminal_command,
      pane_title: row.pane_title,
      cwd: row.cwd,
    })
    const command = ellipsizeHead(commandFull, COMMAND_MAX)
    const cwd = ellipsizeTail(row.cwd ?? '', CWD_MAX)
    const runtime_or_exit = formatRuntimeOrExit(
      {
        section,
        first_seen_at: row.first_seen_at,
        last_changed_at: row.last_changed_at,
        polled_at: row.polled_at,
        output_rate_per_min: row.output_rate_per_min,
        exit_status: row.exit_status,
      },
      nowSec,
    )

    buckets[section].push({
      pane_key: row.pane_key,
      status_pill,
      command,
      cwd,
      runtime_or_exit,
    })

    compactRows.push({
      row: {
        pane_key: row.pane_key,
        status_icon,
        status_color,
        command: ellipsizeHead(commandFull, 28),
        state_short: runtime_or_exit,
      },
      priority: PRIORITY[section],
    })
  }

  // Sort the compact list by section priority; ties stay in DB order
  // (session_name, pane_id) since the SELECT was already sorted.
  compactRows.sort((a, b) => a.priority - b.priority)
  const all_panes_compact = compactRows.map((c) => c.row)

  const sections: Record<Section, SectionView> = {
    failed: { has: buckets.failed.length > 0, title: SECTION_TITLE.failed, items: buckets.failed },
    active: { has: buckets.active.length > 0, title: SECTION_TITLE.active, items: buckets.active },
    quiet:  { has: buckets.quiet.length  > 0, title: SECTION_TITLE.quiet,  items: buckets.quiet  },
    done:   { has: buckets.done.length   > 0, title: SECTION_TITLE.done,   items: buckets.done   },
  }

  const totalPanes = all_panes_compact.length
  const emptyShown = totalPanes === 0
  const emptyMessage = emptyShown
    ? 'No active zellij sessions. Start a session (`zellij`) on this host, then refresh.'
    : ''

  return {
    title: 'Zellij',
    sections,
    all_panes_compact,
    total_count: totalPanes,
    empty: { shown: emptyShown, message: emptyMessage },
  }
}
