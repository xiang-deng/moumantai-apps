/**
 * Shared staleness-chip composition for face resolvers.
 *
 * Renders "Updated Xs ago" / "Updating…" / "⚠ Updated Xs ago" / "Refresh
 * failing". Returns a hidden chip when the factory is undefined (pre-mount
 * or framework not yet wired).
 */

import type { StalenessRecord } from '@moumantai/app'

export interface StalenessChip {
  label: string
  is_failing: boolean
  shown: boolean
}

const HIDDEN: StalenessChip = { label: '', is_failing: false, shown: false }

/**
 * Two overloads:
 *   - App-level task:  `stalenessChip(staleness, 'refresh_games')`
 *   - Face-bound:      `stalenessChip(selfStaleness)` (framework hides the paramsKey)
 *
 * Both tolerate undefined/pre-mount and render "Updating…" when the worker
 * exists but hasn't completed a run yet.
 */
export function stalenessChip(
  selfThunk: (() => StalenessRecord | null) | undefined,
  nowMs?: number,
): StalenessChip
export function stalenessChip(
  factory: ((taskId: string) => StalenessRecord) | undefined,
  taskId: string,
  nowMs?: number,
): StalenessChip
export function stalenessChip(
  factoryOrThunk: ((arg?: any) => StalenessRecord | null) | undefined,
  taskIdOrNowMs?: string | number,
  nowMs: number = Date.now(),
): StalenessChip {
  if (!factoryOrThunk) return HIDDEN
  let rec: StalenessRecord | null
  try {
    if (typeof taskIdOrNowMs === 'string') {
      rec = (factoryOrThunk as (id: string) => StalenessRecord)(taskIdOrNowMs)
    } else {
      if (typeof taskIdOrNowMs === 'number') nowMs = taskIdOrNowMs
      rec = (factoryOrThunk as () => StalenessRecord | null)()
    }
  } catch {
    return HIDDEN
  }
  if (!rec) return { label: 'Updating…', is_failing: false, shown: true }
  const failing = !!rec.isFailing
  if (rec.fetchedAt == null) {
    return {
      label: failing ? 'Refresh failing' : 'Updating…',
      is_failing: failing,
      shown: true,
    }
  }
  const ageSec = Math.max(0, Math.floor(nowMs / 1000) - rec.fetchedAt)
  return {
    label: `${failing ? '⚠ ' : ''}Updated ${formatAge(ageSec)} ago`,
    is_failing: failing,
    shown: true,
  }
}

function formatAge(sec: number): string {
  if (sec < 60) return `${sec}s`
  const m = Math.floor(sec / 60)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h`
  return `${Math.floor(h / 24)}d`
}
