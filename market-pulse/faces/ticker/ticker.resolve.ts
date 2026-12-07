/**
 * `ticker` face resolver — Single-Ticker Intelligence Cockpit (v0.4).
 *
 * Shows live price, monochrome ▲/▼ day change, sparkline, extended hours,
 * Day & 52-Week Range progress bars, concise relative volume, Position P&L
 * (`Value $7,483` · `Total ▲ +$1,583 (+27%)`), Personal Thesis + max 2 short
 * catalyst bullets, and recent symbol alerts with trailing `%` move.
 */

import type { FaceResolve, ToolParameter } from '@moumantai/app'
import { desc, eq } from 'drizzle-orm'
import { catalyst_alerts, watchlist_items, type WatchlistItemRow } from '../../schema.ts'
import {
  assetTypeLabel,
  computeRangePercent,
  formatArrowPct,
  formatArrowUsd,
  formatCompactArrowPct,
  formatEarningsCountdown,
  formatExtendedHours,
  formatPrice,
  formatRelativeTime,
  formatRelativeVolume,
  formatShares,
  formatSignedPct,
  formatUsd,
  marketStateLabel,
  normalizeSymbol,
  parseCatalystBullets,
  sortWatchlistByMove,
  thesisStatusLabel,
  truncateCatalyst,
} from '../../lib/format.ts'
import { stalenessChip } from '../../lib/staleness.ts'

export type TickerParams = {
  symbol?: string
}

export const tickerParams: Record<string, ToolParameter> = {
  symbol: {
    type: 'string',
    description: 'Ticker symbol to inspect (e.g. NVDA, AAPL, BTC-USD). Omit to show the top mover.',
  },
}

export const tickerViewToolDescription =
  'Open the single-ticker cockpit showing live price, sparkline, Day/52W ranges, volume, position P&L, personal thesis, catalyst bullets, and recent alerts. Pass `symbol` (e.g. "NVDA", "BTC-USD"), or omit to show the biggest mover.'

export interface TickerAlertRow {
  id: string
  headline: string
  meta: string
  trailing_pct: string
  is_open: boolean
}

export interface BulletRow {
  line: string
}

export const resolve: FaceResolve = ({ db, params, staleness }) => {
  const nowMs = Date.now()
  const view = params as TickerParams
  const requested = typeof view.symbol === 'string' && view.symbol.trim().length > 0
    ? normalizeSymbol(view.symbol)
    : undefined

  let item: WatchlistItemRow | undefined
  if (requested) {
    item = db
      .select()
      .from(watchlist_items)
      .where(eq(watchlist_items.symbol, requested))
      .get()
  }

  if (!item) {
    const all = sortWatchlistByMove(db.select().from(watchlist_items).all())
    item = all[0]
  }

  const stale = stalenessChip(staleness, 'refresh_quotes', nowMs)

  if (!item) {
    return {
      found: false,
      is_empty: true,
      topbar_title: 'Ticker',
      header_title: 'Ticker',
      symbol: '',
      name: '',
      asset_type_label: '',
      price_display: '—',
      prev_close_display: '—',
      change_pct_display: '—',
      hero_change_spark: '—',
      change_sublabel: 'Day Change',
      market_state_label: '—',
      updated_display: '',
      sparkline: '',
      has_sparkline: false,
      ext_display: '',
      has_ext: false,
      has_day_range: false,
      day_range_pct: 0,
      day_range_label: '',
      has_week52: false,
      week52_pct: 0,
      week52_range_label: '',
      compact_week52_label: '',
      has_ranges: false,
      range_footer: '',
      has_range_footer: false,
      compact_headline: 'No ticker selected',
      compact_sublabel: 'Add a ticker or load Starter Pack',
      has_position: false,
      shares_display: '0',
      avg_cost_display: '—',
      position_value_display: '—',
      position_value_label: 'Position',
      position_total_line: '—',
      position_sub_line: '',
      unrealized_pnl_display: '—',
      compact_position: '',
      thesis_status_label: 'Intact',
      thesis_text: '',
      catalyst_summary: '',
      has_catalyst: false,
      catalyst_bullets: [] as BulletRow[],
      has_bullets: false,
      compact_thesis: '',
      alert_threshold_display: '±3.0%',
      has_alerts: false,
      alerts: [] as TickerAlertRow[],
      staleness: stale,
    }
  }

  const priceDisplay = formatPrice(item.price)
  const prevCloseDisplay = formatPrice(item.prev_close)
  const arrowPctDisplay = formatArrowPct(item.change_pct)
  const compactArrowPct = formatCompactArrowPct(item.change_pct)
  const thesisLabel = thesisStatusLabel(item.thesis_status)
  const mktState = marketStateLabel(item.market_state)
  const changeSublabel =
    mktState !== '—'
      ? mktState
      : item.prev_close != null
        ? `Prev ${prevCloseDisplay}`
        : 'Day Change'

  const sparkline = item.sparkline?.trim() ?? ''
  const hasSparkline = sparkline.length > 0
  const extDisplay = formatExtendedHours(item.ext_label, item.ext_price, item.ext_change_pct)
  const hasExt = extDisplay.length > 0

  // Day & 52-Week range progress bars
  const dayRangePct = computeRangePercent(item.price, item.day_low, item.day_high)
  const hasDayRange = dayRangePct !== null
  const dayRangeLabel = hasDayRange
    ? `Day ${formatPrice(item.day_low)} — ${formatPrice(item.day_high)}`
    : ''

  const week52Pct = computeRangePercent(item.price, item.week52_low, item.week52_high)
  const hasWeek52 = week52Pct !== null
  const week52RangeLabel = hasWeek52
    ? `52W ${formatPrice(item.week52_low)} — ${formatPrice(item.week52_high)} · ${week52Pct}%`
    : ''
  const compactWeek52Label = hasWeek52 ? `52W Range · ${week52Pct}%` : ''

  // Concise range footer: "Vol 0.9×" (+ earnings countdown if present)
  const relVol = formatRelativeVolume(item.volume, item.avg_volume)
  const earningsDisplay = formatEarningsCountdown(item.next_earnings_date, nowMs)
  const footerParts: string[] = []
  if (relVol) footerParts.push(relVol)
  if (earningsDisplay) footerParts.push(earningsDisplay)
  const rangeFooter = footerParts.join(' · ')
  const hasRangeFooter = rangeFooter.length > 0
  const hasRanges = hasDayRange || hasWeek52 || hasRangeFooter

  // Position P&L: "Value $7,483" · "Total ▲ +$1,583 (+27%)"
  const hasPosition = item.shares > 0
  const positionValue =
    hasPosition && item.price != null ? item.shares * item.price : null
  const positionValueLabel =
    positionValue != null ? `Value ${formatUsd(positionValue)}` : 'Position'
  const costBasis = hasPosition && item.avg_cost > 0 ? item.shares * item.avg_cost : null
  const unrealizedPnl =
    positionValue != null && costBasis != null ? positionValue - costBasis : null
  const unrealizedPnlPct =
    unrealizedPnl != null && costBasis != null && costBasis > 0
      ? (unrealizedPnl / costBasis) * 100
      : null

  const unrealizedDisplay =
    unrealizedPnl != null
      ? `${formatArrowUsd(unrealizedPnl)}${unrealizedPnlPct != null ? ` (${formatSignedPct(unrealizedPnlPct)})` : ''}`
      : '—'

  const positionTotalLine =
    unrealizedPnl != null ? `Total ${unrealizedDisplay}` : ''
  const positionSubLine = hasPosition
    ? `${formatShares(item.shares)} sh${item.avg_cost > 0 ? ` · Avg ${formatPrice(item.avg_cost)}` : ''}`
    : ''

  const compactPosition = hasPosition
    ? `${formatShares(item.shares)} sh · ${formatUsd(positionValue)} · ${unrealizedDisplay}`
    : ''

  // Thesis & max 2 short catalyst bullets
  const catalystSummary = item.catalyst_summary?.trim() ?? ''
  const thesisText =
    item.thesis.trim() || 'No personal thesis written yet. Tap Edit Thesis to record one.'
  const compactThesis = truncateCatalyst(
    catalystSummary ? catalystSummary : thesisText,
    52,
  )

  const bullets: BulletRow[] = parseCatalystBullets(item.catalyst_bullets_json)
    .slice(0, 2)
    .map((b) => ({
      line: `• ${truncateCatalyst(b, 78)}`,
    }))

  const recentAlerts = db
    .select()
    .from(catalyst_alerts)
    .where(eq(catalyst_alerts.symbol, item.symbol))
    .orderBy(desc(catalyst_alerts.triggered_at))
    .limit(5)
    .all()

  const alertRows: TickerAlertRow[] = recentAlerts.map((a) => ({
    id: a.id,
    headline: truncateCatalyst(a.headline, 58),
    meta: `${formatRelativeTime(a.triggered_at, nowMs)}${a.acknowledged === 1 ? ' · Acked' : ' · Tap to ack'}`,
    trailing_pct: formatCompactArrowPct(a.change_pct),
    is_open: a.acknowledged === 0,
  }))

  const compactSublabel = `${compactArrowPct}${hasSparkline ? ` · ${sparkline}` : ` · ${changeSublabel}`}`
  const heroChangeSpark = `${arrowPctDisplay}${hasSparkline ? ` · ${sparkline}` : ''}`

  return {
    found: true,
    is_empty: false,
    topbar_title: 'Ticker',
    header_title: `${item.symbol} · ${item.name}`,
    symbol: item.symbol,
    name: item.name,
    asset_type_label: assetTypeLabel(item.asset_type),
    price_display: priceDisplay,
    prev_close_display: prevCloseDisplay,
    change_pct_display: arrowPctDisplay,
    hero_change_spark: heroChangeSpark,
    change_sublabel: changeSublabel,
    market_state_label: mktState,
    updated_display: formatRelativeTime(item.quote_updated_at, nowMs),
    sparkline,
    has_sparkline: hasSparkline,
    ext_display: extDisplay,
    has_ext: hasExt,
    has_day_range: hasDayRange,
    day_range_pct: dayRangePct ?? 0,
    day_range_label: dayRangeLabel,
    has_week52: hasWeek52,
    week52_pct: week52Pct ?? 0,
    week52_range_label: week52RangeLabel,
    compact_week52_label: compactWeek52Label,
    has_ranges: hasRanges,
    range_footer: rangeFooter,
    has_range_footer: hasRangeFooter,
    compact_headline: `${item.symbol} ${priceDisplay}`,
    compact_sublabel: compactSublabel,
    has_position: hasPosition,
    shares_display: formatShares(item.shares),
    avg_cost_display: item.avg_cost > 0 ? formatPrice(item.avg_cost) : '—',
    position_value_display: formatUsd(positionValue),
    position_value_label: positionValueLabel,
    position_total_line: positionTotalLine,
    position_sub_line: positionSubLine,
    unrealized_pnl_display: unrealizedDisplay,
    compact_position: compactPosition,
    thesis_status_label: `Thesis: ${thesisLabel}`,
    thesis_text: thesisText,
    catalyst_summary: catalystSummary || 'No catalyst logged yet.',
    has_catalyst: catalystSummary.length > 0,
    catalyst_bullets: bullets,
    has_bullets: bullets.length > 0,
    compact_thesis: compactThesis,
    alert_threshold_display: `Alert ±${item.alert_threshold_pct.toFixed(1)}%`,
    has_alerts: alertRows.length > 0,
    alerts: alertRows,
    staleness: stale,
  }
}
