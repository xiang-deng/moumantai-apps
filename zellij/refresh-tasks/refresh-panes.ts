/**
 * `refresh_panes` — app-level refresh task.
 *
 * Each tick: list sessions → list panes per session → dump-screen per pane
 * → upsert cache_panes → prune panes missing for ≥ 2 ticks.
 *
 * Body is exported as `runRefreshPanes` so the `refresh_panes` tool shares it.
 *
 * Cadence: any pane active → `2s`; all running quiet → `10s`; otherwise `60s`.
 */

import { defineRefreshTask } from '@moumantai/app'
import { inArray } from 'drizzle-orm'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'

import { cache_panes } from '../schema.ts'
import { buildConflictUpdateColumns } from '../lib/drizzle-helpers.ts'
import { appRefreshContext, zellijBinary } from '../lib/refresh-ctx.ts'
import {
  listSessions,
  listPanesJson,
  dumpScreen,
  ZellijNotInstalledError,
  type ZellijCliOptions,
} from '../lib/zellij-cli.ts'
import { parseListPanes, type ParsedPane } from '../lib/parse-list-panes.ts'
import {
  capViewport, hashViewport, extractTailLine, countLines,
  emptyRateWindow, recordSample, computeRate, type RateWindow,
} from '../lib/viewport.ts'

/** 2 consecutive missed polls before deletion — debounces transient zellij hiccups. */
const PRUNE_DEBOUNCE_TICKS = 2

// Module-level transient state. Both rebuild safely on server restart —
// missed counts start at 0 (safe), output rate stabilizes after ~60s.
const missedCount = new Map<string, number>()
const outputRateWindows = new Map<string, RateWindow>()
let zellijMissingLoggedAt = 0  // unix sec; rate-limits the "binary missing" log

export interface RunRefreshPanesOptions {
  db: BetterSQLite3Database
  /** Resolved app config. `zellij_binary` is the only field consumed. */
  config: { zellij_binary: string }
  /** Optional: pin the wall clock for deterministic tests. */
  nowMs?: number
}

export interface RunRefreshPanesResult {
  /** Total panes upserted this tick. */
  totalPanes: number
  /** Sessions discovered. */
  sessions: string[]
  /** Suggested next interval. */
  nextRun: string
  /** True when zellij binary was missing this tick. */
  zellijMissing: boolean
  /** Stable hash of (pane_key, viewport_hash, exited, exit_status) for fingerprint dedup. */
  fingerprint: string
}

// ---------------------------------------------------------------------------
// Main body
// ---------------------------------------------------------------------------

export async function runRefreshPanes(
  opts: RunRefreshPanesOptions,
): Promise<RunRefreshPanesResult> {
  const nowMs = opts.nowMs ?? Date.now()
  const nowSec = Math.floor(nowMs / 1000)
  const cliOpts: ZellijCliOptions = { binary: opts.config.zellij_binary }

  let sessions: string[]
  try {
    sessions = await listSessions(cliOpts)
  } catch (err) {
    if (err instanceof ZellijNotInstalledError) {
      // Log once per minute to avoid spam during slow-poll.
      if (nowSec - zellijMissingLoggedAt > 60) {
        console.warn(`[zellij] ${err.message}`)
        zellijMissingLoggedAt = nowSec
      }
      return {
        totalPanes: 0,
        sessions: [],
        nextRun: '60s',
        zellijMissing: true,
        fingerprint: '',
      }
    }
    throw err
  }

  // Reset the "binary missing" log gate now that listSessions succeeded.
  zellijMissingLoggedAt = 0

  // --- Step 1: collect parsed panes across all sessions --------------------

  const seenKeys = new Set<string>()
  const collected: Array<{ session: string; pane: ParsedPane }> = []

  for (const session of sessions) {
    let raw: unknown
    try {
      raw = await listPanesJson(session, cliOpts)
    } catch {
      // Session vanished between list-sessions and list-panes; debounce will prune.
      continue
    }
    for (const pane of parseListPanes(raw)) {
      collected.push({ session, pane })
      seenKeys.add(`${session}:${pane.pane_id}`)
    }
  }

  // --- Step 2: dump-screen + build upsert rows ------------------------------

  const rows: Array<typeof cache_panes.$inferInsert> = []
  const existing = collected.length > 0
    ? new Map(
        opts.db
          .select({
            pane_key: cache_panes.pane_key,
            viewport_hash: cache_panes.viewport_hash,
            last_changed_at: cache_panes.last_changed_at,
            first_seen_at: cache_panes.first_seen_at,
          })
          .from(cache_panes)
          .where(inArray(cache_panes.pane_key, Array.from(seenKeys)))
          .all()
          .map((r) => [r.pane_key, r] as const),
      )
    : new Map<string, { pane_key: string; viewport_hash: string | null; last_changed_at: number; first_seen_at: number }>()

  for (const { session, pane } of collected) {
    const pane_key = `${session}:${pane.pane_id}`

    let viewport = ''
    if (!pane.exited) {
      try {
        viewport = await dumpScreen(session, pane.pane_id, cliOpts)
      } catch {
        // Pane closed mid-poll or transient error; debounce will prune if gone.
        continue
      }
    }
    viewport = capViewport(viewport)
    const viewport_hash = viewport ? hashViewport(viewport) : ''
    const tail_line = extractTailLine(viewport)
    const lineCount = countLines(viewport)

    const prior = existing.get(pane_key)
    const last_changed_at =
      prior && prior.viewport_hash === viewport_hash && viewport_hash !== ''
        ? prior.last_changed_at
        : nowSec
    const first_seen_at = prior?.first_seen_at ?? nowSec

    // Rolling output-rate window.
    let window = outputRateWindows.get(pane_key)
    if (!window) {
      window = emptyRateWindow()
      outputRateWindows.set(pane_key, window)
    }
    recordSample(window, nowSec, lineCount)
    const output_rate_per_min = computeRate(window)

    rows.push({
      pane_key,
      session_name: session,
      pane_id: pane.pane_id,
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
      output_rate_per_min,
      tail_line,
      first_seen_at,
      polled_at: nowSec,
    })

    // Reset miss counter on any sighting.
    missedCount.delete(pane_key)
  }

  if (rows.length > 0) {
    opts.db.insert(cache_panes)
      .values(rows)
      .onConflictDoUpdate({
        target: cache_panes.pane_key,
        set: buildConflictUpdateColumns(cache_panes, [
          'session_name', 'pane_id', 'tab_id', 'tab_name',
          'command', 'terminal_command', 'pane_title', 'cwd',
          'is_focused', 'is_floating',
          'exited', 'exit_status', 'viewport_text', 'viewport_hash',
          'last_changed_at', 'output_rate_per_min', 'tail_line', 'polled_at',
        ]),
      })
      .run()
  }

  // --- Step 3: prune rows missing for >= debounce ticks ---------------------

  const allCached = opts.db
    .select({ pane_key: cache_panes.pane_key })
    .from(cache_panes)
    .all()
  const toDelete: string[] = []
  for (const { pane_key } of allCached) {
    if (seenKeys.has(pane_key)) continue
    const count = (missedCount.get(pane_key) ?? 0) + 1
    if (count >= PRUNE_DEBOUNCE_TICKS) {
      toDelete.push(pane_key)
      missedCount.delete(pane_key)
      outputRateWindows.delete(pane_key)
    } else {
      missedCount.set(pane_key, count)
    }
  }
  if (toDelete.length > 0) {
    opts.db.delete(cache_panes).where(inArray(cache_panes.pane_key, toDelete)).run()
  }

  // --- Step 4: compute nextRun + fingerprint -------------------------------

  const anyActive = rows.some(
    (r) => r.exited === 0 && (nowSec - (r.last_changed_at ?? 0)) <= 30,
  )
  const anyRunning = rows.some((r) => r.exited === 0)
  const nextRun = anyActive ? '2s' : anyRunning ? '10s' : '60s'

  const fingerprintInput = rows
    .map((r) => `${r.pane_key}|${r.viewport_hash}|${r.exited}|${r.exit_status ?? ''}`)
    .sort()
    .join('\n')
  const fingerprint = fingerprintInput
    ? hashViewport(fingerprintInput).slice(0, 32)
    : ''

  return {
    totalPanes: rows.length,
    sessions,
    nextRun,
    zellijMissing: false,
    fingerprint,
  }
}

// ---------------------------------------------------------------------------
// defineRefreshTask wrapper
// ---------------------------------------------------------------------------

export default defineRefreshTask({
  id: 'refresh_panes',
  every: '10s',
  // mountedOnly default = true; warmup default = true. So on first app open
  // we fire one tick immediately and start the regular cadence.
  run: async (raw) => {
    const ctx = appRefreshContext(raw)
    const result = await runRefreshPanes({
      db: ctx.db,
      config: { zellij_binary: zellijBinary(ctx.settings) },
    })
    return result.fingerprint
      ? { nextRun: result.nextRun, fingerprint: result.fingerprint }
      : { nextRun: result.nextRun }
  },
})
