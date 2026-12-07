/**
 * Formatting, normalization, directional indicator, range, and portfolio math
 * helpers for Market Pulse (v0.3).
 *
 * Pure functions shared across resolvers, tools, and refresh tasks so display
 * strings, monochrome directional arrows, and P&L/allocation metrics stay
 * consistent across Phone, Watch, Rokid Glasses, and chat.
 */

import type { AssetType, ThesisStatus, WatchlistItemRow } from '../schema.ts'

export const CATALYST_MAX_LEN = 80

/** Normalize a ticker symbol to trimmed uppercase (e.g. " nvda " -> "NVDA"). */
export function normalizeSymbol(raw: string): string {
  return raw.trim().toUpperCase()
}

/** Truncate a catalyst headline/summary to <= maxLen chars for HUD readability. */
export function truncateCatalyst(raw: string, maxLen: number = CATALYST_MAX_LEN): string {
  const clean = raw.replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLen) return clean
  return `${clean.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`
}

/** Format a quote price cleanly across crypto ($96,420), equities ($142.30), and sub-$1 tokens ($0.4250). */
export function formatPrice(price: number | null | undefined, currency = 'USD'): string {
  if (price == null || !Number.isFinite(price)) return '—'
  const prefix = currency === 'USD' ? '$' : `${currency} `
  const abs = Math.abs(price)
  if (abs >= 10_000) {
    return `${prefix}${Math.round(price).toLocaleString('en-US')}`
  }
  if (abs >= 1) {
    return `${prefix}${price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
  return `${prefix}${price.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`
}

/** Compact price for tight 227px Watch & Glasses rows ($96.4k, $150, $42.50, $0.425). */
export function formatCompactPrice(price: number | null | undefined): string {
  if (price == null || !Number.isFinite(price)) return '—'
  const abs = Math.abs(price)
  if (abs >= 10_000) {
    return `$${(price / 1000).toFixed(1)}k`
  }
  if (abs >= 100) {
    return `$${Math.round(price)}`
  }
  if (abs >= 1) {
    return `$${price.toFixed(2)}`
  }
  return `$${price.toFixed(3)}`
}

/** Format a signed percentage move (e.g. "+3.8%", "-1.4%", "0.0%", "—"). */
export function formatSignedPct(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct)) return '—'
  const rounded = Math.round(pct * 10) / 10
  if (Object.is(rounded, -0) || rounded === 0) return '0.0%'
  const sign = rounded > 0 ? '+' : ''
  return `${sign}${rounded.toFixed(1)}%`
}

/** Monochrome-safe directional percentage ("▲ +3.8%" / "▼ -4.2%" / "0.0%" / "—"). */
export function formatArrowPct(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct)) return '—'
  const rounded = Math.round(pct * 10) / 10
  if (Object.is(rounded, -0) || rounded === 0) return '0.0%'
  return rounded > 0 ? `▲ +${rounded.toFixed(1)}%` : `▼ ${rounded.toFixed(1)}%`
}

/** Ultra-compact directional percentage for Watch/Glasses ("▲3.8%" / "▼4.2%" / "0.0%"). */
export function formatCompactArrowPct(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct)) return '—'
  const rounded = Math.round(pct * 10) / 10
  if (Object.is(rounded, -0) || rounded === 0) return '0.0%'
  return rounded > 0 ? `▲${rounded.toFixed(1)}%` : `▼${Math.abs(rounded).toFixed(1)}%`
}

/** Format a signed dollar amount (e.g. "+$1,240", "-$85.50"). */
export function formatSignedUsd(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return '—'
  const abs = Math.abs(amount)
  const sign = amount > 0 ? '+' : amount < 0 ? '-' : ''
  const formatted = abs >= 1000
    ? Math.round(abs).toLocaleString('en-US')
    : abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${sign}$${formatted}`
}

/** Monochrome-safe directional dollar amount ("▲ +$1,240" / "▼ -$2,260"). */
export function formatArrowUsd(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return '—'
  if (Math.abs(amount) < 0.005) return '$0.00'
  const arrow = amount > 0 ? '▲' : '▼'
  return `${arrow} ${formatSignedUsd(amount)}`
}

/** Format an unsigned dollar value (e.g. "$48,250"). */
export function formatUsd(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return '—'
  const abs = Math.abs(amount)
  const sign = amount < 0 ? '-' : ''
  const formatted = abs >= 1000
    ? Math.round(abs).toLocaleString('en-US')
    : abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${sign}$${formatted}`
}

/** Format share/coin quantity concisely. */
export function formatShares(shares: number): string {
  if (!Number.isFinite(shares) || shares === 0) return '0'
  if (Number.isInteger(shares)) return shares.toLocaleString('en-US')
  return shares.toLocaleString('en-US', { maximumFractionDigits: 4 })
}

/** Compute where `price` sits inside `[low, high]` as an integer percentage `0..100`. */
export function computeRangePercent(
  price: number | null | undefined,
  low: number | null | undefined,
  high: number | null | undefined,
): number | null {
  if (
    price == null ||
    low == null ||
    high == null ||
    !Number.isFinite(price) ||
    !Number.isFinite(low) ||
    !Number.isFinite(high) ||
    high <= low
  ) {
    return null
  }
  const raw = ((price - low) / (high - low)) * 100
  return Math.max(0, Math.min(100, Math.round(raw)))
}

/** Format raw share/coin volume concisely (e.g. "48.2M", "1.4B", "820K"). */
export function formatCompactVolume(volume: number | null | undefined): string {
  if (volume == null || !Number.isFinite(volume) || volume <= 0) return '—'
  if (volume >= 1_000_000_000) return `${(volume / 1_000_000_000).toFixed(1)}B`
  if (volume >= 1_000_000) return `${(volume / 1_000_000).toFixed(1)}M`
  if (volume >= 1_000) return `${Math.round(volume / 1_000)}K`
  return `${Math.round(volume)}`
}

/** Format relative volume ratio (e.g. "Vol 2.1×"), or empty string if unavailable. */
export function formatRelativeVolume(
  volume: number | null | undefined,
  avgVolume: number | null | undefined,
): string {
  if (
    volume == null ||
    avgVolume == null ||
    !Number.isFinite(volume) ||
    !Number.isFinite(avgVolume) ||
    volume <= 0 ||
    avgVolume <= 0
  ) {
    return ''
  }
  const ratio = volume / avgVolume
  return `Vol ${ratio.toFixed(1)}×`
}

/** Format pre/post-market extended hours badge (e.g. "AH $151.20 ▲+0.9%"). */
export function formatExtendedHours(
  extLabel: string | null | undefined,
  extPrice: number | null | undefined,
  extChangePct: number | null | undefined,
): string {
  if (!extLabel || extPrice == null || !Number.isFinite(extPrice)) return ''
  const pct = extChangePct != null && Number.isFinite(extChangePct)
    ? ` ${formatCompactArrowPct(extChangePct)}`
    : ''
  return `${extLabel} ${formatPrice(extPrice)}${pct}`
}

/** Format an ISO YYYY-MM-DD earnings date as a concise countdown (e.g. "Earnings in 12d (Dec 16)"). */
export function formatEarningsCountdown(
  isoDate: string | null | undefined,
  nowMs: number = Date.now(),
): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate.trim())) return ''
  const targetMs = Date.parse(`${isoDate.trim()}T12:00:00Z`)
  if (!Number.isFinite(targetMs)) return ''
  const nowDay = new Date(nowMs)
  const todayNoonMs = Date.UTC(
    nowDay.getUTCFullYear(),
    nowDay.getUTCMonth(),
    nowDay.getUTCDate(),
    12,
    0,
    0,
  )
  const diffDays = Math.round((targetMs - todayNoonMs) / 86_400_000)
  if (diffDays < -1) return ''
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(targetMs))
  if (diffDays <= 0) return `Earnings today (${dateLabel})`
  return `Earnings in ${diffDays}d (${dateLabel})`
}

/** Safely parse stored JSON bullet array (max 3 concise bullets). */
export function parseCatalystBullets(rawJson: string | null | undefined): string[] {
  if (!rawJson) return []
  try {
    const parsed: unknown = JSON.parse(rawJson)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .slice(0, 3)
      .map((s) => truncateCatalyst(s, 110))
  } catch {
    return []
  }
}

export function thesisStatusLabel(status: string): string {
  switch (status as ThesisStatus) {
    case 'intact': return 'Intact'
    case 'watch': return 'Watch'
    case 'broken': return 'Broken'
    default: return 'Intact'
  }
}

/** Format an unsigned dollar value concisely for Watch/Glasses (e.g. "$43.1k", "$840"). */
export function formatCompactUsd(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return '—'
  const abs = Math.abs(amount)
  const sign = amount < 0 ? '-' : ''
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}k`
  return `${sign}$${Math.round(abs)}`
}

/** Shorten crypto pairs like "BTC-USD" -> "BTC" for ultra-tight Watch/Glasses headlines. */
export function compactSymbol(symbol: string): string {
  return symbol.replace(/-(USD|USDT|EUR|GBP)$/, '')
}

/** Verified cross-device Material icon name for a ticker's move direction. */
export function thesisStatusIcon(_status: string, changePct: number | null | undefined): string {
  if (changePct != null && Number.isFinite(changePct)) {
    if (changePct > 0.05) return 'arrow_upward'
    if (changePct < -0.05) return 'arrow_downward'
  }
  return 'trending_up'
}

export function assetTypeLabel(assetType: string): string {
  switch (assetType as AssetType) {
    case 'etf': return 'ETF'
    case 'crypto': return 'Crypto'
    default: return 'Stock'
  }
}

export function marketStateLabel(state: string | null | undefined): string {
  switch ((state ?? '').toUpperCase()) {
    case 'REGULAR': return 'Market Open'
    case 'PRE':
    case 'PREPRE': return 'Pre-Market'
    case 'POST':
    case 'POSTPOST': return 'After-Hours'
    case 'CLOSED': return 'Closed'
    default: return state ? state : '—'
  }
}

/** Format relative age from an ISO-8601 timestamp (e.g. "2m ago", "3h ago"). */
export function formatRelativeTime(iso: string | null | undefined, nowMs: number = Date.now()): string {
  if (!iso) return 'Never'
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return '—'
  const diffSec = Math.max(0, Math.floor((nowMs - t) / 1000))
  if (diffSec < 60) return `${diffSec}s ago`
  const m = Math.floor(diffSec / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

export interface PortfolioMetrics {
  has_holdings: boolean
  holdings_count: number
  total_value: number
  total_cost: number
  total_pnl: number
  total_pnl_pct: number | null
  day_pnl: number
  day_pnl_pct: number | null
  top_mover: WatchlistItemRow | null
}

/** Compute aggregate portfolio valuation, day P&L, unrealized P&L, and top mover. */
export function computePortfolioMetrics(items: readonly WatchlistItemRow[]): PortfolioMetrics {
  let holdingsCount = 0
  let totalValue = 0
  let totalCost = 0
  let dayPnl = 0
  let prevTotalValue = 0
  let topMover: WatchlistItemRow | null = null
  let topAbsMove = -1

  for (const item of items) {
    const absMove = item.change_pct != null && Number.isFinite(item.change_pct)
      ? Math.abs(item.change_pct)
      : -1
    if (absMove > topAbsMove) {
      topAbsMove = absMove
      topMover = item
    } else if (topMover == null) {
      topMover = item
    }

    if (item.shares > 0 && item.price != null && Number.isFinite(item.price)) {
      holdingsCount += 1
      const positionValue = item.shares * item.price
      totalValue += positionValue
      if (item.avg_cost > 0) {
        totalCost += item.shares * item.avg_cost
      }
      if (item.prev_close != null && Number.isFinite(item.prev_close) && item.prev_close > 0) {
        dayPnl += item.shares * (item.price - item.prev_close)
        prevTotalValue += item.shares * item.prev_close
      }
    }
  }

  const totalPnl = totalCost > 0 ? totalValue - totalCost : 0
  const totalPnlPct = totalCost > 0 ? (totalPnl / totalCost) * 100 : null
  const dayPnlPct = prevTotalValue > 0 ? (dayPnl / prevTotalValue) * 100 : null

  return {
    has_holdings: holdingsCount > 0,
    holdings_count: holdingsCount,
    total_value: totalValue,
    total_cost: totalCost,
    total_pnl: totalPnl,
    total_pnl_pct: totalPnlPct,
    day_pnl: dayPnl,
    day_pnl_pct: dayPnlPct,
    top_mover: topMover,
  }
}

export interface AllocationBreakdown {
  has_allocation: boolean
  stocks_pct: number
  crypto_pct: number
  stocks_label: string
  crypto_label: string
  has_stocks: boolean
  has_crypto: boolean
  top_holding_pct: number
  top_holding_label: string
  has_top_holding: boolean
}

/** Compute Stocks/ETFs vs Crypto allocation percentages + largest position weight. */
export function computeAllocationBreakdown(items: readonly WatchlistItemRow[]): AllocationBreakdown {
  let totalValue = 0
  let stocksValue = 0
  let cryptoValue = 0
  let topSymbol = ''
  let topValue = 0

  for (const item of items) {
    if (item.shares <= 0 || item.price == null || !Number.isFinite(item.price) || item.price <= 0) {
      continue
    }
    const val = item.shares * item.price
    totalValue += val
    if (item.asset_type === 'crypto') {
      cryptoValue += val
    } else {
      stocksValue += val
    }
    if (val > topValue) {
      topValue = val
      topSymbol = item.symbol
    }
  }

  if (totalValue <= 0) {
    return {
      has_allocation: false,
      stocks_pct: 0,
      crypto_pct: 0,
      stocks_label: 'Stocks / ETFs 0%',
      crypto_label: 'Crypto 0%',
      has_stocks: false,
      has_crypto: false,
      top_holding_pct: 0,
      top_holding_label: '',
      has_top_holding: false,
    }
  }

  const stocksPct = Math.round((stocksValue / totalValue) * 100)
  const cryptoPct = stocksValue > 0 && cryptoValue > 0 ? Math.max(0, 100 - stocksPct) : Math.round((cryptoValue / totalValue) * 100)
  const topPct = Math.round((topValue / totalValue) * 100)

  return {
    has_allocation: true,
    stocks_pct: stocksPct,
    crypto_pct: cryptoPct,
    stocks_label: `Stocks ${stocksPct}%`,
    crypto_label: `Crypto ${cryptoPct}%`,
    has_stocks: stocksValue > 0,
    has_crypto: cryptoValue > 0,
    top_holding_pct: topPct,
    top_holding_label: `Top: ${topSymbol} ${topPct}%`,
    has_top_holding: topSymbol.length > 0,
  }
}

/** Sort watchlist rows by biggest |change_pct| descending, then symbol ascending. */
export function sortWatchlistByMove(items: readonly WatchlistItemRow[]): WatchlistItemRow[] {
  return [...items].sort((a, b) => {
    const am = a.change_pct != null && Number.isFinite(a.change_pct) ? Math.abs(a.change_pct) : -1
    const bm = b.change_pct != null && Number.isFinite(b.change_pct) ? Math.abs(b.change_pct) : -1
    if (bm !== am) return bm - am
    return a.symbol.localeCompare(b.symbol)
  })
}
