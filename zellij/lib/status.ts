/**
 * Pane → display status mapping. Pure functions over `cache_panes` row shape.
 * The resolver uses these to build the section model + per-card labels.
 *
 * Status emoji policy (literal text, since the design-system doesn't have
 * a font_family field for monospace and we can't add new component variants):
 *   ✗ red cross    failed (exited non-zero)
 *   ●  filled dot  active (running, recently changed)
 *   ⚪ empty dot   quiet  (running, idle ≥ 30s)
 *   ✓ check        done   (exited 0, within last 1h)
 */

export type Section = 'failed' | 'active' | 'quiet' | 'done'

export const SECTION_TITLE: Record<Section, string> = {
  failed: 'Failed',
  active: 'Active',
  quiet: 'Quiet',
  done: 'Done',
}

export const STATUS_DOT: Record<Section, string> = {
  failed: '✗',
  active: '●',
  quiet: '⚪',
  done: '✓',
}

export const STATUS_PILL: Record<Section, string> = {
  failed: 'EXITED',
  active: 'RUNNING',
  quiet: 'QUIET',
  done: 'DONE',
}

/** Material Symbols icon per section. No-circle variants: `play_circle`/
 *  `pause_circle` are absent from the ESP32 icon map. */
export const STATUS_ICON: Record<Section, string> = {
  failed: 'cancel',
  active: 'play_arrow',
  quiet: 'pause',
  done: 'check_circle',
}

/** Material color token per section. */
export const STATUS_COLOR: Record<Section, string> = {
  failed: 'error',
  active: 'primary',
  quiet: 'onSurfaceVariant',
  done: 'tertiary',
}

/** Threshold (seconds since last_changed_at) below which a running pane is "active". */
const ACTIVE_THRESHOLD_SEC = 30

/** Threshold (seconds since polled_at) above which a cleanly-exited pane is hidden. */
const DONE_RETENTION_SEC = 3600

export interface PaneRow {
  exited: number             // 0/1
  exit_status: number | null
  last_changed_at: number    // unix sec
  polled_at: number          // unix sec
}

/**
 * Assign a pane to its section, or `null` if it should be hidden (old clean exit).
 */
export function assignSection(row: PaneRow, nowSec: number): Section | null {
  if (row.exited === 1) {
    if ((row.exit_status ?? 0) !== 0) return 'failed'
    if (nowSec - row.polled_at <= DONE_RETENTION_SEC) return 'done'
    return null  // Hidden — exited cleanly more than an hour ago.
  }
  if (nowSec - row.last_changed_at <= ACTIVE_THRESHOLD_SEC) return 'active'
  return 'quiet'
}

// --- Time-since formatting -------------------------------------------------

/** "14m" / "2h" / "45s" — coarse, single-unit. */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 48) return `${h}h`
  return `${Math.floor(h / 24)}d`
}

// --- runtime_or_exit composite label --------------------------------------

export interface PaneCardLabelInput {
  section: Section
  first_seen_at: number
  last_changed_at: number
  polled_at: number
  output_rate_per_min: number
  exit_status: number | null
}

/**
 * Single collapsed status label per card:
 *   active: "14m (250 ln/min)"   (rate omitted when 0)
 *   quiet:  "idle 1h"
 *   failed: "exit 142 (4m ago)"
 *   done:   "exited 12m ago"
 */
export function formatRuntimeOrExit(input: PaneCardLabelInput, nowSec: number): string {
  switch (input.section) {
    case 'active': {
      const runtime = formatDuration(nowSec - input.first_seen_at)
      if (input.output_rate_per_min > 0) {
        return `${runtime} (${input.output_rate_per_min} ln/min)`
      }
      return runtime
    }
    case 'quiet': {
      const idle = formatDuration(nowSec - input.last_changed_at)
      return `idle ${idle}`
    }
    case 'failed': {
      const ago = formatDuration(nowSec - input.polled_at)
      return `exit ${input.exit_status ?? '?'} (${ago} ago)`
    }
    case 'done': {
      const ago = formatDuration(nowSec - input.polled_at)
      return `exited ${ago} ago`
    }
  }
}
