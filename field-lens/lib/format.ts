/**
 * Pure formatting helpers shared by Field Lens resolvers and tools.
 * Zero I/O, deterministic, safe against malformed JSON or dates.
 */

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const

/** Format an ISO timestamp as concise relative time or short date ("2m ago", "3h ago", "Apr 16"). */
export function formatRelativeTime(iso: string | null | undefined, nowMs = Date.now()): string {
  if (!iso) return ''
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return ''
  const diffSec = Math.floor((nowMs - ts) / 1000)
  if (diffSec < 60) return 'Just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDays = Math.floor(diffHr / 24)
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return `${diffDays}d ago`
  const d = new Date(ts)
  return `${MONTHS_SHORT[d.getUTCMonth()] ?? ''} ${d.getUTCDate()}`
}

/** Normalize comma-separated tags into deduplicated, lowercase, trimmed tokens. */
export function normalizeTags(raw: string | null | undefined): string {
  if (!raw) return ''
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of raw.split(',')) {
    const clean = part.trim().toLowerCase()
    if (clean && !seen.has(clean)) {
      seen.add(clean)
      out.push(clean)
    }
  }
  return out.join(',')
}

/** Render tags for UI display ("#snack · #protein"). */
export function formatTagsDisplay(raw: string | null | undefined): string {
  if (!raw) return ''
  const parts = raw
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
  if (parts.length === 0) return ''
  return parts.map((t) => `#${t}`).join(' · ')
}

/** Parse a JSON string array of crisp pro/con bullets safely (max 3). */
export function parseBulletList(raw: string | null | undefined): string[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item): item is string => typeof item === 'string')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3)
  } catch {
    return []
  }
}

/** Serialize up to 3 clean string bullets into a JSON string (or null when empty). */
export function serializeBulletList(items: readonly string[] | undefined): string | null {
  if (!items || items.length === 0) return null
  const clean = items.map((s) => s.trim()).filter(Boolean).slice(0, 3)
  return clean.length > 0 ? JSON.stringify(clean) : null
}

/** Format portion multiplier cleanly ("½×", "1×", "1.5×"). */
export function formatPortionLabel(mult: number): string {
  if (mult === 0.5) return '½×'
  if (mult === 1.5) return '1.5×'
  return '1×'
}

/** Compute scaled calories & protein for a capture with base nutrition. */
export function computeScaledNutrition(
  baseCalories: number | null | undefined,
  baseProteinG: number | null | undefined,
  multiplier: number,
): { calories: number | null; proteinG: number | null } {
  const safeMult = Number.isFinite(multiplier) && multiplier > 0 ? multiplier : 1
  const calories =
    typeof baseCalories === 'number' && Number.isFinite(baseCalories)
      ? Math.round(baseCalories * safeMult)
      : null
  const proteinG =
    typeof baseProteinG === 'number' && Number.isFinite(baseProteinG)
      ? Math.round(baseProteinG * safeMult)
      : null
  return { calories, proteinG }
}

/** Convert extracted_json into a single concise human-readable line for expanded cards. */
export function summarizeExtractedJson(raw: string | null | undefined): string {
  if (!raw) return ''
  const trimmed = raw.trim()
  if (!trimmed) return ''
  try {
    const parsed: unknown = JSON.parse(trimmed)
    if (parsed === null || typeof parsed !== 'object') {
      return String(parsed)
    }
    if (Array.isArray(parsed)) {
      return `${parsed.length} extracted item${parsed.length === 1 ? '' : 's'}`
    }
    const entries = Object.entries(parsed as Record<string, unknown>)
    const bits: string[] = []
    for (const [key, val] of entries.slice(0, 5)) {
      if (val === null || val === undefined || val === '') continue
      const label = key.replace(/_/g, ' ')
      if (Array.isArray(val)) {
        bits.push(`${label}: ${val.length} items`)
      } else if (typeof val === 'object') {
        bits.push(`${label}: {...}`)
      } else {
        bits.push(`${label}: ${String(val)}`)
      }
    }
    return bits.join(' · ')
  } catch {
    return trimmed.length > 90 ? `${trimmed.slice(0, 87)}...` : trimmed
  }
}

/** Truncate text safely for compact HUD surfaces. */
export function truncateHud(text: string, maxLen = 72): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLen) return clean
  return `${clean.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`
}
