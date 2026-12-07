/**
 * Shared staleness-chip composition for Market Pulse face resolvers.
 *
 * Tolerates undefined/pre-mount staleness records and formats concise
 * freshness strings suitable for both expanded and compact faces.
 */

import type { StalenessRecord } from '@moumantai/app'

export interface StalenessChip {
  label: string
  is_failing: boolean
  shown: boolean
}

const HIDDEN: StalenessChip = { label: '', is_failing: false, shown: false }

export function stalenessChip(
  factory: ((taskId: string) => StalenessRecord) | undefined,
  taskId: string,
  nowMs: number = Date.now(),
): StalenessChip {
  if (!factory) return HIDDEN
  let rec: StalenessRecord | null
  try {
    rec = factory(taskId)
  } catch {
    return HIDDEN
  }
  if (!rec) return { label: 'Updating…', is_failing: false, shown: true }
  const failing = Boolean(rec.isFailing)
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
