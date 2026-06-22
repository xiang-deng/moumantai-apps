/**
 * Single-pane refresh for the pane face's face-bound refresh.
 *
 * Re-polls one session's pane list, dumps the viewport, and upserts the row.
 * Does not touch missed-count or prune logic — those are owned by the
 * app-level refresh task.
 */

import { eq } from 'drizzle-orm'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'

import { cache_panes } from '../schema.js'
import { buildConflictUpdateColumns } from './drizzle-helpers.js'
import { listPanesJson, dumpScreen, type ZellijCliOptions } from './zellij-cli.js'
import { parseListPanes } from './parse-list-panes.js'
import { capViewport, hashViewport, extractTailLine } from './viewport.js'

export interface RefreshSinglePaneResult {
  pane_key: string
  exited: boolean
  exit_status: number | null
  viewport_hash: string
  last_changed_at: number
}

/**
 * Refresh one pane. Returns the updated row metadata on success, or `null`
 * when the pane is no longer present in zellij (caller should signal stale).
 */
export async function refreshSinglePane(
  db: BetterSQLite3Database,
  session: string,
  paneId: string,
  cliOpts: ZellijCliOptions = {},
): Promise<RefreshSinglePaneResult | null> {
  const pane_key = `${session}:${paneId}`
  const nowSec = Math.floor(Date.now() / 1000)

  // Find this pane in the session's current pane list.
  let raw: unknown
  try {
    raw = await listPanesJson(session, cliOpts)
  } catch {
    return null
  }
  const pane = parseListPanes(raw).find((p) => p.pane_id === paneId)
  if (!pane) return null

  // Dump its viewport (skip if exited — there's nothing live to capture).
  let viewport = ''
  if (!pane.exited) {
    try {
      viewport = await dumpScreen(session, paneId, cliOpts)
    } catch {
      // Pane closed mid-call; leave viewport empty, upsert what we have.
      viewport = ''
    }
  }
  viewport = capViewport(viewport)
  const viewport_hash = viewport ? hashViewport(viewport) : ''
  const tail_line = extractTailLine(viewport)

  // Preserve last_changed_at when the hash didn't change.
  const prior = db
    .select({
      viewport_hash: cache_panes.viewport_hash,
      last_changed_at: cache_panes.last_changed_at,
      first_seen_at: cache_panes.first_seen_at,
    })
    .from(cache_panes)
    .where(eq(cache_panes.pane_key, pane_key))
    .get()

  const last_changed_at =
    prior && prior.viewport_hash === viewport_hash && viewport_hash !== ''
      ? prior.last_changed_at
      : nowSec
  const first_seen_at = prior?.first_seen_at ?? nowSec

  db.insert(cache_panes)
    .values({
      pane_key,
      session_name: session,
      pane_id: paneId,
      tab_id: pane.tab_id,
      tab_name: pane.tab_name,
      command: pane.command,
      terminal_command: pane.terminal_command,
      pane_title: pane.pane_title,
      cwd: pane.cwd,
      is_focused: pane.is_focused ? 1 : 0,
      is_floating: pane.is_floating ? 1 : 0,
      exited: pane.exited ? 1 : 0,
      exit_status: pane.exit_status,
      viewport_text: viewport,
      viewport_hash,
      last_changed_at,
      // output_rate_per_min is omitted from `set` below — app-level task owns it.
      output_rate_per_min: 0,
      tail_line,
      first_seen_at,
      polled_at: nowSec,
    })
    .onConflictDoUpdate({
      target: cache_panes.pane_key,
      set: buildConflictUpdateColumns(cache_panes, [
        'session_name', 'pane_id', 'tab_id', 'tab_name',
        'command', 'terminal_command', 'pane_title', 'cwd',
        'is_focused', 'is_floating',
        'exited', 'exit_status', 'viewport_text', 'viewport_hash',
        'last_changed_at', 'tail_line', 'polled_at',
      ]),
    })
    .run()

  return {
    pane_key,
    exited: pane.exited,
    exit_status: pane.exit_status,
    viewport_hash,
    last_changed_at,
  }
}
