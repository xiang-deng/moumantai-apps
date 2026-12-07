import { desc } from 'drizzle-orm'
import type { FaceResolve, ToolParameter } from '@moumantai/app'
import { captures } from '../../schema.ts'
import {
  MODE_META,
  TARGET_APP_LABEL,
  gradeFromScore,
  normalizeCaptureMode,
  normalizeGrade,
  normalizeTargetApp,
} from '../../context.ts'
import {
  formatRelativeTime,
  formatTagsDisplay,
  parseBulletList,
  summarizeExtractedJson,
  truncateHud,
} from '../../lib/format.ts'

export type VaultParams = {
  mode_filter?: string
  query?: string
}

export const vaultParams: Record<string, ToolParameter> = {
  mode_filter: {
    type: 'string',
    description:
      "Filter vault captures: 'all' (default), 'compare', 'scan', 'remember', or 'pinned'.",
  },
  query: {
    type: 'string',
    description:
      'Optional case-insensitive search text matched against title, verdict, details, and tags.',
  },
}

export const vaultViewToolDescription =
  'Open the Field Lens Visual Memory Vault to browse or search saved captures. Pass `mode_filter` (all|compare|scan|remember|pinned) or `query` to filter; pass `{}` to reset.'

type ModeFilter = 'all' | 'compare' | 'scan' | 'remember' | 'pinned'

function normalizeVaultFilter(value: unknown): ModeFilter {
  if (
    value === 'compare' ||
    value === 'scan' ||
    value === 'remember' ||
    value === 'pinned'
  ) {
    return value
  }
  return 'all'
}

export const resolve: FaceResolve = ({ db, params }) => {
  const view = params as VaultParams
  const modeFilter = normalizeVaultFilter(view.mode_filter)
  const rawQuery = typeof view.query === 'string' ? view.query.trim() : ''
  const needle = rawQuery.toLowerCase()

  const allRows = db
    .select()
    .from(captures)
    .orderBy(desc(captures.pinned), desc(captures.captured_at), desc(captures.createdAt))
    .all()

  const pinnedCount = allRows.filter((r) => r.pinned === 1).length
  const unroutedCount = allRows.filter((r) => r.target_app !== 'none' && r.routed === 0).length

  const filtered = allRows.filter((r) => {
    if (modeFilter === 'pinned' && r.pinned !== 1) return false
    if (
      (modeFilter === 'compare' || modeFilter === 'scan' || modeFilter === 'remember') &&
      r.mode !== modeFilter
    ) {
      return false
    }
    if (needle) {
      const hay = `${r.title} ${r.verdict} ${r.details} ${r.tags} ${r.barcode ?? ''}`.toLowerCase()
      if (!hay.includes(needle)) return false
    }
    return true
  })

  const nowMs = Date.now()
  const mapped = filtered.slice(0, 30).map((r) => {
    const mode = normalizeCaptureMode(r.mode)
    const targetApp = normalizeTargetApp(r.target_app)
    const hasTarget = targetApp !== 'none'
    const routed = r.routed === 1
    const pinned = r.pinned === 1
    const showRouteBtn = hasTarget && !routed
    const routeBtnLabel = r.action_label?.trim()
      ? r.action_label.trim()
      : hasTarget
        ? `Log to ${TARGET_APP_LABEL[targetApp]}`
        : 'Confirm'
    const timeLabel = formatRelativeTime(r.captured_at, nowMs)
    const statusBit = routed
      ? `${TARGET_APP_LABEL[targetApp]} · Routed ✓`
      : hasTarget
        ? `${TARGET_APP_LABEL[targetApp]} · Pending`
        : 'Memory'
    const statusLine = [pinned ? 'Pinned' : '', statusBit, timeLabel].filter(Boolean).join(' · ')
    const tagsDisplay = formatTagsDisplay(r.tags)
    const extractedSummary = summarizeExtractedJson(r.extracted_json)
    const showDetails = r.details.trim().length > 0 && r.details.trim() !== r.verdict.trim()

    const hasScore = typeof r.score === 'number' && Number.isFinite(r.score)
    const scoreVal = hasScore ? Math.max(0, Math.min(100, Math.round(r.score!))) : null
    const grade = normalizeGrade(r.grade) ?? (scoreVal !== null ? gradeFromScore(scoreVal) : null)
    const scoreBadge =
      scoreVal !== null ? (grade ? `${scoreVal} · ${grade}` : `${scoreVal}`) : ''

    const pros = parseBulletList(r.pros_json)
    const cons = parseBulletList(r.cons_json)
    const prosConsBits: string[] = []
    if (pros[0]) prosConsBits.push(`✓ ${pros[0]}`)
    if (cons[0]) prosConsBits.push(`⚠ ${cons[0]}`)
    const prosConsLine = prosConsBits.join(' · ')

    const compactPrefix =
      scoreVal !== null ? `${scoreVal} · ` : pinned ? '★ ' : routed ? '✓ ' : ''
    const compactSupporting = truncateHud(`${compactPrefix}${r.verdict}`, 36)
    const trailingBadge =
      scoreBadge || (pinned ? '★' : routed ? '✓' : '')
    const listSupporting = truncateHud(
      [r.verdict, routed ? 'Logged' : '', timeLabel].filter(Boolean).join(' · '),
      58,
    )

    return {
      id: r.id,
      title: r.title,
      verdict: r.verdict,
      details: r.details,
      show_details: showDetails,
      mode,
      mode_label: MODE_META[mode].label,
      mode_icon: MODE_META[mode].icon,
      has_score: hasScore,
      score_badge: scoreBadge,
      trailing_badge: trailingBadge,
      list_supporting: listSupporting,
      pros_cons_line: prosConsLine,
      has_pros_cons: prosConsLine.length > 0,
      target_app: targetApp,
      target_label: TARGET_APP_LABEL[targetApp],
      has_target: hasTarget,
      routed,
      show_route_btn: showRouteBtn,
      route_btn_label: routeBtnLabel,
      pinned,
      pin_btn_label: pinned ? 'Saved' : 'Save',
      pin_btn_icon: pinned ? 'star' : 'bookmark',
      status_line: statusLine,
      tags_display: tagsDisplay,
      has_tags: tagsDisplay.length > 0,
      extracted_summary: extractedSummary,
      has_extracted: extractedSummary.length > 0,
      captured_display: timeLabel,
      compact_supporting: compactSupporting,
    }
  })

  const countWord = filtered.length === 1 ? '1 memory' : `${filtered.length} memories`
  const headlineParts = [countWord]
  if (pinnedCount > 0 && modeFilter === 'all' && !rawQuery) {
    headlineParts.push(`${pinnedCount} pinned`)
  }
  if (unroutedCount > 0 && modeFilter === 'all' && !rawQuery) {
    headlineParts.push(`${unroutedCount} to route`)
  }

  return {
    summary: {
      total_count: allRows.length,
      filtered_count: filtered.length,
      pinned_count: pinnedCount,
      unrouted_count: unroutedCount,
      headline: filtered.length > 0 ? headlineParts.join(' · ') : 'Visual Memory Vault',
      filter_all_selected: modeFilter === 'all',
      filter_compare_selected: modeFilter === 'compare',
      filter_scan_selected: modeFilter === 'scan',
      filter_remember_selected: modeFilter === 'remember',
      filter_pinned_selected: modeFilter === 'pinned',
      query_label: rawQuery ? `Filtered by "${rawQuery}"` : '',
      has_query: rawQuery.length > 0,
    },
    compact_captures: mapped.slice(0, 4),
    captures: mapped,
    is_empty: mapped.length === 0,
  }
}
