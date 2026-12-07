/**
 * `pulse` face resolver — Apple Stocks / Robinhood-grade Markets HUD (v0.4).
 *
 * Synchronous pure read of `watchlist_items`, `catalyst_alerts`, and
 * `macro_snapshots`. Shared by both `pulse.compact.ts` (Watch / Rokid Glasses)
 * and `pulse.expanded.ts` (Phone / Web).
 */

import type { FaceResolve, ToolParameter } from '@moumantai/app'
import { desc, eq } from 'drizzle-orm'
import { catalyst_alerts, macro_snapshots, watchlist_items } from '../../schema.ts'
import {
  compactSymbol,
  computeAllocationBreakdown,
  computePortfolioMetrics,
  computeRangePercent,
  formatArrowUsd,
  formatCompactArrowPct,
  formatCompactPrice,
  formatCompactUsd,
  formatPrice,
  formatRelativeTime,
  formatSignedPct,
  formatSignedUsd,
  formatUsd,
  sortWatchlistByMove,
  thesisStatusIcon,
  thesisStatusLabel,
  truncateCatalyst,
} from '../../lib/format.ts'
import { stalenessChip } from '../../lib/staleness.ts'

export type AssetFilter = 'all' | 'stocks' | 'crypto'

export type PulseParams = {
  asset_filter?: string
}

export const pulseParams: Record<string, ToolParameter> = {
  asset_filter: {
    type: 'string',
    description:
      "Filter the watchlist by asset class: 'all' (default), 'stocks' (stocks & ETFs), or 'crypto'.",
  },
}

export const pulseViewToolDescription =
  "Show the Market Pulse live watchlist, macro context (SPY/QQQ/F&G), portfolio P&L, allocation, and active catalyst alerts. Optionally pass `asset_filter` ('all' | 'stocks' | 'crypto')."

export interface WatchlistDisplayRow {
  symbol: string
  name: string
  asset_type: string
  price_display: string
  change_pct_display: string
  sparkline: string
  thesis_status: string
  thesis_badge: string
  catalyst_line: string
  compact_headline: string
  compact_supporting: string
  expanded_headline: string
  expanded_supporting: string
  expanded_trailing: string
  leading_icon: string
}

function normalizeFilter(raw: unknown): AssetFilter {
  if (raw === 'stocks' || raw === 'crypto') return raw
  return 'all'
}

/** Shorten company name for clean <= 20 char ticker headline (e.g. "NVDA · NVIDIA"). */
function shortDisplayHeadline(symbol: string, name: string): string {
  const cleanName = name
    .replace(/,?\s+(Inc\.?|Corp\.?|Corporation|Ltd\.?|LLC|USD)$/i, '')
    .trim()
  if (!cleanName || cleanName.toUpperCase() === symbol.toUpperCase()) return symbol
  const combined = `${symbol} · ${cleanName}`
  return combined.length <= 20 ? combined : symbol
}

export const resolve: FaceResolve = ({ db, params, staleness }) => {
  const nowMs = Date.now()
  const view = params as PulseParams
  const activeFilter = normalizeFilter(view.asset_filter)

  const rawItems = db.select().from(watchlist_items).all()
  const sortedAll = sortWatchlistByMove(rawItems)
  const metrics = computePortfolioMetrics(sortedAll)
  const allocation = computeAllocationBreakdown(sortedAll)

  const filtered = sortedAll.filter((item) => {
    if (activeFilter === 'stocks') return item.asset_type !== 'crypto'
    if (activeFilter === 'crypto') return item.asset_type === 'crypto'
    return true
  })

  const openAlerts = db
    .select()
    .from(catalyst_alerts)
    .where(eq(catalyst_alerts.acknowledged, 0))
    .orderBy(desc(catalyst_alerts.triggered_at))
    .all()

  const topAlert = openAlerts[0]

  // Macro context: SPY ▼1.5% · QQQ ▼2.6% · F&G 9
  const rawMacro = db.select().from(macro_snapshots).all()
  const macroByKey = new Map(rawMacro.map((m) => [m.key, m]))
  const orderedMacroKeys = ['SPY', 'QQQ', 'FNG'] as const
  const macroParts: string[] = []
  for (const key of orderedMacroKeys) {
    const row = macroByKey.get(key)
    if (row) macroParts.push(`${row.label} ${row.value_text}`)
  }
  const macroLine = macroParts.join(' · ')
  const compactMacroBadge = macroParts[0] ?? ''

  // Subtle updated timestamp text (e.g. "2m ago")
  let latestQuoteIso: string | null = null
  for (const item of sortedAll) {
    if (item.quote_updated_at && (!latestQuoteIso || item.quote_updated_at > latestQuoteIso)) {
      latestQuoteIso = item.quote_updated_at
    }
  }
  const updatedShort = latestQuoteIso ? formatRelativeTime(latestQuoteIso, nowMs) : ''

  const toDisplayRow = (item: (typeof sortedAll)[number]): WatchlistDisplayRow => {
    const priceStr = formatPrice(item.price)
    const compactPriceStr = formatCompactPrice(item.price)
    const compactArrowPct = formatCompactArrowPct(item.change_pct)
    const thesisLabel = thesisStatusLabel(item.thesis_status)
    const sparkFull = item.sparkline?.trim() ?? ''
    const spark5 = sparkFull.length > 5 ? sparkFull.slice(-5) : sparkFull
    const week52Pct = computeRangePercent(item.price, item.week52_low, item.week52_high)

    const catalyst = item.catalyst_summary
      ? truncateCatalyst(item.catalyst_summary, 64)
      : item.thesis
        ? truncateCatalyst(item.thesis, 64)
        : `Alert at ±${item.alert_threshold_pct}%`

    // Watch / Rokid Glasses: crisp 3-token headline + ultra-clean supporting
    const shortSym = compactSymbol(item.symbol)
    const compactHeadline = `${shortSym}  ${compactPriceStr}  ${compactArrowPct}`
    const compactSupParts: string[] = []
    if (spark5) compactSupParts.push(spark5)
    if (week52Pct != null) compactSupParts.push(`52W ${week52Pct}%`)
    if (compactSupParts.length === 0) compactSupParts.push(thesisLabel)
    const compactSupporting = compactSupParts.join(' · ')

    // Phone / Web Apple Stocks style:
    // Left: `NVDA · NVIDIA` / `▁▃▄▆█ · 52W 88% · Watch`
    // Right (`trailing_content`): `$138.81 · ▼7.8%`
    const expandedHeadline = shortDisplayHeadline(item.symbol, item.name)
    const expandedSupParts: string[] = []
    if (spark5) expandedSupParts.push(spark5)
    if (week52Pct != null) expandedSupParts.push(`52W ${week52Pct}%`)
    expandedSupParts.push(thesisLabel)
    const expandedSupporting = expandedSupParts.join(' · ')
    const expandedTrailing = `${priceStr} · ${compactArrowPct}`

    return {
      symbol: item.symbol,
      name: item.name,
      asset_type: item.asset_type,
      price_display: priceStr,
      change_pct_display: formatSignedPct(item.change_pct),
      sparkline: sparkFull,
      thesis_status: item.thesis_status,
      thesis_badge: `Thesis: ${thesisLabel}`,
      catalyst_line: catalyst,
      compact_headline: compactHeadline,
      compact_supporting: compactSupporting,
      expanded_headline: expandedHeadline,
      expanded_supporting: expandedSupporting,
      expanded_trailing: expandedTrailing,
      leading_icon: thesisStatusIcon(item.thesis_status, item.change_pct),
    }
  }

  const allDisplayRows = sortedAll.map(toDisplayRow)
  const filteredDisplayRows = filtered.map(toDisplayRow)

  const topMoverDisplay = metrics.top_mover
    ? `${compactSymbol(metrics.top_mover.symbol)} ${formatCompactArrowPct(metrics.top_mover.change_pct)}`
    : '—'

  const dayPnlPctStr =
    metrics.has_holdings && metrics.day_pnl_pct != null
      ? formatSignedPct(metrics.day_pnl_pct)
      : ''

  const totalPnlPctStr =
    metrics.total_pnl_pct != null ? formatSignedPct(metrics.total_pnl_pct) : ''

  // Expanded calm hero card lines
  const heroDayLine = metrics.has_holdings
    ? `${formatArrowUsd(metrics.day_pnl)}${dayPnlPctStr ? ` (${dayPnlPctStr})` : ''} today`
    : topMoverDisplay

  const heroTotalLine = metrics.has_holdings
    ? `Total ${formatSignedUsd(metrics.total_pnl)}${totalPnlPctStr ? ` (${totalPnlPctStr})` : ''}`
    : ''

  const heroPnlLine = metrics.has_holdings
    ? `${heroDayLine} · Total ${formatSignedUsd(metrics.total_pnl)}`
    : topMoverDisplay

  // Compact 2-line KPI: "Day ▼ -$3,147" / "$43.1k · -6.8% · SPY ▼1.5%"
  const compactValue = metrics.has_holdings
    ? `Day ${formatArrowUsd(metrics.day_pnl)}`
    : topMoverDisplay

  const compactLabelParts: string[] = []
  if (metrics.has_holdings) {
    compactLabelParts.push(formatCompactUsd(metrics.total_value))
    if (dayPnlPctStr) compactLabelParts.push(dayPnlPctStr)
  } else if (sortedAll.length > 0) {
    compactLabelParts.push('Top Mover')
  }
  if (compactMacroBadge) compactLabelParts.push(compactMacroBadge)
  const compactLabel = compactLabelParts.length > 0 ? compactLabelParts.join(' · ') : 'Markets'

  // Alert card lines
  const alertCountWord = openAlerts.length === 1 ? '1 Alert' : `${openAlerts.length} Alerts`
  const alertHeaderExpanded = topAlert
    ? `⚠ ${alertCountWord} · ${topAlert.symbol} ${formatCompactArrowPct(topAlert.change_pct)}`
    : ''
  const alertHeaderCompact = topAlert
    ? `${alertCountWord} · ${compactSymbol(topAlert.symbol)} ${formatCompactArrowPct(topAlert.change_pct)}`
    : ''
  const alertHeadlineExpanded = topAlert ? truncateCatalyst(topAlert.headline, 58) : ''
  const alertHeadlineCompact = topAlert ? truncateCatalyst(topAlert.headline, 42) : ''

  return {
    macro: {
      has: macroParts.length > 0,
      line: macroLine,
      compact_badge: compactMacroBadge,
      show_standalone: !metrics.has_holdings && macroParts.length > 0,
    },
    filter: {
      active: activeFilter,
      all: activeFilter === 'all',
      stocks: activeFilter === 'stocks',
      crypto: activeFilter === 'crypto',
    },
    portfolio: {
      has_holdings: metrics.has_holdings,
      total_value_display: formatUsd(metrics.total_value),
      hero_day_line: heroDayLine,
      hero_total_line: heroTotalLine,
      hero_pnl_line: heroPnlLine,
      day_pnl_display: formatArrowUsd(metrics.day_pnl),
      day_pnl_pct_display: dayPnlPctStr ? `Day P&L · ${dayPnlPctStr}` : 'Day P&L',
      total_pnl_display: formatArrowUsd(metrics.total_pnl),
      total_pnl_pct_display: totalPnlPctStr ? `Total · ${totalPnlPctStr}` : 'Total P&L',
      top_mover_display: topMoverDisplay,
      compact_value: compactValue,
      compact_label: compactLabel,
    },
    allocation,
    alert: {
      has: topAlert !== undefined,
      count: openAlerts.length,
      badge: alertHeaderExpanded,
      compact_header: alertHeaderCompact,
      top_id: topAlert?.id ?? '',
      top_symbol: topAlert?.symbol ?? '',
      top_headline: alertHeadlineExpanded,
      top_compact: alertHeadlineCompact,
    },
    items: filteredDisplayRows,
    compact_items: allDisplayRows.slice(0, 3),
    has_items: filteredDisplayRows.length > 0,
    has_any_items: allDisplayRows.length > 0,
    filter_empty: allDisplayRows.length > 0 && filteredDisplayRows.length === 0,
    is_empty: allDisplayRows.length === 0,
    updated_short: updatedShort,
    staleness: stalenessChip(staleness, 'refresh_quotes', nowMs),
  }
}
