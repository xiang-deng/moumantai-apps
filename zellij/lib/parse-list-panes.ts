/**
 * Parse `zellij action list-panes --json` output into a typed pane array.
 *
 * Tolerant of two known wire shapes:
 *   1. Flat array: `[{...pane1}, {...pane2}, ...]`
 *   2. Tab-keyed object: `{ "0": [{...}, {...}], "1": [...] }` (older versions)
 *
 * Fields are normalized to our internal `ParsedPane` shape. Missing optional
 * fields default sensibly (`is_focused → false`, `exit_status → null`).
 * Panes with no usable `id` are dropped (we can't address them).
 */

import type { RawZellijPane } from './zellij-cli.ts'

export interface ParsedPane {
  /** zellij pane id, in whatever form list-panes returned (e.g. 'terminal_5' or '5'). */
  pane_id: string
  tab_id: string | null
  tab_name: string | null
  command: string | null
  terminal_command: string | null
  pane_title: string | null
  cwd: string | null
  is_focused: boolean
  is_floating: boolean
  exited: boolean
  exit_status: number | null
}

function coerceId(v: unknown): string | null {
  if (typeof v === 'string' && v.length > 0) return v
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  return null
}

function coerceBool(v: unknown): boolean {
  return v === true
}

function coerceStr(v: unknown): string | null {
  if (typeof v === 'string' && v.length > 0) return v
  return null
}

/**
 * Strip zellij's activity-marker prefixes (`※` unread, `·` focused, etc.)
 * from a pane title. These are zellij's status-bar cues, not part of the
 * program's title.
 */
function stripTitleMarkers(s: string | null): string | null {
  if (!s) return s
  const cleaned = s.replace(/^([※·●○⚪✓✗]\s*)+/u, '').trim()
  return cleaned.length > 0 ? cleaned : null
}

function coerceIntOrNull(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  return null
}

function parseOne(raw: RawZellijPane, fallbackTabId: string | null = null): ParsedPane | null {
  const pane_id = coerceId(raw.id)
  if (!pane_id) return null
  return {
    pane_id,
    tab_id: coerceId(raw.tab_id) ?? fallbackTabId,
    tab_name: coerceStr(raw.tab_name),
    command: coerceStr(raw.pane_command),
    terminal_command: coerceStr(raw.terminal_command),
    pane_title: stripTitleMarkers(coerceStr(raw.title)),
    cwd: coerceStr(raw.pane_cwd),
    is_focused: coerceBool(raw.is_focused),
    is_floating: coerceBool(raw.is_floating),
    exited: coerceBool(raw.exited),
    exit_status: coerceIntOrNull(raw.exit_status),
  }
}

/**
 * Normalize either wire shape to a flat array of parsed panes.
 *
 * Returns [] for any unexpected shape rather than throwing — the refresh
 * task tolerates an occasional empty list (the missing-pane debounce
 * absorbs single-tick anomalies).
 */
export function parseListPanes(raw: unknown): ParsedPane[] {
  if (Array.isArray(raw)) {
    return raw
      .map((p) => (typeof p === 'object' && p !== null ? parseOne(p as RawZellijPane) : null))
      .filter((p): p is ParsedPane => p !== null)
  }

  if (typeof raw === 'object' && raw !== null) {
    // Tab-keyed object: { "tab_id": [panes...] }
    const out: ParsedPane[] = []
    for (const [tabKey, value] of Object.entries(raw as Record<string, unknown>)) {
      if (!Array.isArray(value)) continue
      for (const p of value) {
        if (typeof p !== 'object' || p === null) continue
        const parsed = parseOne(p as RawZellijPane, tabKey)
        if (parsed) out.push(parsed)
      }
    }
    return out
  }

  return []
}
