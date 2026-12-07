import { count, desc, eq } from 'drizzle-orm'
import type { FaceResolve, ToolParameter } from '@moumantai/app'
import { captures, decision_rules } from '../../schema.ts'
import {
  MODE_META,
  TARGET_APP_LABEL,
  gradeFromScore,
  normalizeCaptureMode,
  normalizeGrade,
  normalizeMode,
  normalizePortionMultiplier,
  normalizeTargetApp,
  type FieldLensContext,
} from '../../context.ts'
import {
  computeScaledNutrition,
  parseBulletList,
  truncateHud,
} from '../../lib/format.ts'

export type LensParams = {
  capture_id?: string
}

export const lensParams: Record<string, ToolParameter> = {
  capture_id: {
    type: 'string',
    description:
      'Optional capture id to inspect in full detail from the Vault. Omit (or pass `{}`) to show the latest capture.',
  },
}

export const lensViewToolDescription =
  'Open the primary Field Lens detail view showing the active mode (Auto / Compare / Scan / Save), a Yuka-style Fit Score verdict with portion scaling and routing actions, and pinned memories. Pass `capture_id` to inspect a specific capture from the Vault, or `{}` for the latest capture.'

function extractShortSubject(title: string): string {
  return title.split(/\s+vs\.?\s+/i)[0]?.trim() || title
}

function buildCompactHeadline(title: string, score: number | null, grade: string | null): string {
  const shortSubject = extractShortSubject(title)
  if (score === null) return truncateHud(shortSubject, 22)
  const gradeSuffix = grade ? ` (${grade})` : ''
  return truncateHud(`${score} · ${shortSubject}${gradeSuffix}`, 22)
}

function buildCompactPinnedLine(title: string, verdict: string): string {
  const shortTitle = title.replace(/^Parking\s+/i, '').replace(/\s*·\s*/g, ' ').trim()
  const shortNote = verdict.replace(/^near\s+/i, '').trim()
  return truncateHud(`★ ${shortTitle} · ${shortNote}`, 30)
}

function extractDollarAmount(extractedJson: string | null | undefined): string | null {
  if (!extractedJson) return null
  try {
    const parsed: unknown = JSON.parse(extractedJson)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const amount = (parsed as Record<string, unknown>)['amount']
      if (typeof amount === 'number' && Number.isFinite(amount)) {
        return `$${amount.toFixed(2)}`
      }
    }
  } catch {
    return null
  }
  return null
}

export const resolve: FaceResolve = ({ db, params, context }) => {
  const view = params as LensParams
  const ctx = (context ?? {}) as Partial<FieldLensContext>
  const activeMode = normalizeMode(ctx.active_mode)
  const modeMeta = MODE_META[activeMode]

  const totalCaptures = db.select({ total: count() }).from(captures).get()?.total ?? 0
  const requestedId = typeof view.capture_id === 'string' ? view.capture_id.trim() : ''

  let selectedRow = requestedId
    ? (db.select().from(captures).where(eq(captures.id, requestedId)).get() ?? null)
    : null
  const isDetailView = selectedRow !== null

  if (!selectedRow) {
    selectedRow =
      db
        .select()
        .from(captures)
        .orderBy(desc(captures.captured_at), desc(captures.createdAt))
        .limit(1)
        .get() ?? null
  }

  const pinnedRows = db
    .select()
    .from(captures)
    .where(eq(captures.pinned, 1))
    .orderBy(desc(captures.captured_at), desc(captures.createdAt))
    .limit(3)
    .all()

  const allRules = db.select().from(decision_rules).all()
  const activeRulesCount = allRules.filter((r) => r.active === 1).length
  const totalRulesCount = allRules.length

  const latestMode = selectedRow ? normalizeCaptureMode(selectedRow.mode) : 'compare'
  const latestTarget = selectedRow ? normalizeTargetApp(selectedRow.target_app) : 'none'
  const latestRouted = selectedRow ? selectedRow.routed === 1 : false
  const latestPinned = selectedRow ? selectedRow.pinned === 1 : false
  const latestHasTarget = selectedRow !== null && latestTarget !== 'none'
  const latestShowRouteAction = latestHasTarget && !latestRouted

  const portionMult = normalizePortionMultiplier(selectedRow?.portion_multiplier)
  const scaled = computeScaledNutrition(
    selectedRow?.base_calories,
    selectedRow?.base_protein_g,
    portionMult,
  )

  const latestRouteLabel = selectedRow?.action_label?.trim()
    ? selectedRow.action_label.trim()
    : scaled.calories !== null
      ? `Log ${scaled.calories} kcal`
      : latestHasTarget
        ? `Log to ${TARGET_APP_LABEL[latestTarget]}`
        : 'Confirm'

  // Fit Score fields
  const rawScore = selectedRow?.score
  const hasScore = typeof rawScore === 'number' && Number.isFinite(rawScore)
  const scoreValue = hasScore ? Math.max(0, Math.min(100, Math.round(rawScore))) : 100
  const resolvedGrade =
    normalizeGrade(selectedRow?.grade) ?? (hasScore ? gradeFromScore(scoreValue) : null)

  const pros = parseBulletList(selectedRow?.pros_json)
  const cons = parseBulletList(selectedRow?.cons_json)
  const prosLine = pros[0] ? `✓ ${pros[0]}` : ''
  const consLine = cons[0] ? `⚠ ${cons[0]}` : ''

  const imageUrl = selectedRow?.image_url?.trim() ?? ''
  const hasImage = imageUrl.length > 0

  // Concise hero title + single metric line (zero duplication)
  const heroTitle = selectedRow ? extractShortSubject(selectedRow.title) : ''
  const metricBits: string[] = []
  if (scaled.calories !== null) metricBits.push(`${scaled.calories} kcal`)
  if (scaled.proteinG !== null) metricBits.push(`${scaled.proteinG}g P`)
  if (metricBits.length === 0) {
    const dollar = extractDollarAmount(selectedRow?.extracted_json)
    if (dollar) metricBits.push(dollar)
  }
  if (latestHasTarget) {
    metricBits.push(TARGET_APP_LABEL[latestTarget])
  } else if (selectedRow) {
    metricBits.push(MODE_META[latestMode].label)
  }
  const metricLine = metricBits.join(' · ')

  // Compact HUD lines (<= 22 chars title, <= 34 chars summary, monochrome-safe)
  const compactHeadline = selectedRow
    ? buildCompactHeadline(selectedRow.title, hasScore ? scoreValue : null, resolvedGrade)
    : ''

  let compactSummary = ''
  if (selectedRow) {
    if (scaled.calories !== null) {
      const bits: string[] = [`${scaled.calories} kcal`]
      if (scaled.proteinG !== null) bits.push(`${scaled.proteinG}g P`)
      const shortCon = cons[0]?.replace(/\s*\([^)]*\)/g, '').trim()
      if (shortCon) bits.push(shortCon.replace(/^Skip\s+granola\s+/i, 'Skip '))
      compactSummary = truncateHud(bits.join(' · '), 34)
    } else if (pros[0]) {
      compactSummary = truncateHud(pros[0], 34)
    } else {
      compactSummary = truncateHud(selectedRow.verdict, 34)
    }
  }

  // Cal AI Quick Portion Strip (chips only, no redundant caption)
  const showPortionStrip =
    selectedRow !== null && selectedRow.base_calories !== null && !latestRouted

  const topPinnedRow = pinnedRows[0] ?? null
  const pinned_items = pinnedRows.map((p) => ({
    id: p.id,
    title: p.title,
    verdict: p.verdict,
  }))

  const rulesLabel =
    activeRulesCount === 0
      ? 'No active rules'
      : activeRulesCount === 1
        ? '1 active rule'
        : `${activeRulesCount} active rules`

  const compactModeLabel = `Mode: ${modeMeta.shortLabel} ↻`
  const vaultChipLabel = totalCaptures > 0 ? `Vault (${totalCaptures}) ›` : 'Vault ›'

  return {
    mode: {
      active: activeMode,
      label: modeMeta.label,
      compact_chip_label: compactModeLabel,
      hint: modeMeta.hint,
      is_auto: activeMode === 'auto',
      is_compare: activeMode === 'compare',
      is_scan: activeMode === 'scan',
      is_remember: activeMode === 'remember',
    },
    nav: {
      is_detail_view: isDetailView,
      show_back_to_vault: isDetailView,
      show_open_vault: !isDetailView,
      vault_count: totalCaptures,
      vault_chip_label: vaultChipLabel,
    },
    has_capture: selectedRow !== null,
    is_empty: selectedRow === null,
    latest: {
      id: selectedRow?.id ?? '',
      title: heroTitle,
      full_title: selectedRow?.title ?? '',
      verdict: selectedRow?.verdict ?? '',
      metric_line: metricLine,
      compact_headline: compactHeadline,
      compact_verdict: compactSummary,
      routed: latestRouted,
      show_route_action: latestShowRouteAction,
      route_button_label: latestRouteLabel,
      pinned: latestPinned,
      pin_button_label: latestPinned ? 'Saved' : 'Save',
      pin_button_icon: latestPinned ? 'star' : 'bookmark',
      compact_pin_label: latestPinned ? 'Unpin' : 'Pin',
      has_score: hasScore,
      show_unscored_title: !hasScore,
      score_value: scoreValue,
      score_display: hasScore ? String(scoreValue) : '--',
      grade_label: resolvedGrade ? `Grade ${resolvedGrade}` : 'Vault',
      pros_line: prosLine,
      has_pros: prosLine.length > 0,
      cons_line: consLine,
      has_cons: consLine.length > 0,
      image_url: imageUrl,
      has_image: hasImage,
      show_portion_strip: showPortionStrip,
      portion_multiplier: portionMult,
      portion_half_selected: portionMult === 0.5,
      portion_one_selected: portionMult === 1,
      portion_one_half_selected: portionMult === 1.5,
    },
    has_pinned: topPinnedRow !== null,
    top_pinned: {
      id: topPinnedRow?.id ?? '',
      title: topPinnedRow?.title ?? '',
      verdict: topPinnedRow?.verdict ?? '',
      compact_line: topPinnedRow
        ? buildCompactPinnedLine(topPinnedRow.title, topPinnedRow.verdict)
        : '',
    },
    pinned_items,
    rules_summary: {
      active_count: activeRulesCount,
      total_count: totalRulesCount,
      label: rulesLabel,
    },
  }
}
