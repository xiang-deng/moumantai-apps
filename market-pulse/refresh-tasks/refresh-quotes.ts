/**
 * `refresh_quotes` — app-level refresh task & shared refresh engine (v0.3).
 *
 * Fetches Yahoo Finance quotes (including sparklines, day & 52W ranges, volume,
 * and pre/post-market extended hours) for watched symbols, refreshes macro
 * benchmark snapshots (`SPY`, `QQQ`, Crypto `FNG`), optionally enriches stock
 * earnings dates if `FINNHUB_API_KEY` is configured, and triggers
 * `catalyst_alerts` (with 4-hour dedup and up to 3 best-effort news bullets)
 * whenever `|change_pct| >= alert_threshold_pct`.
 *
 * Adaptive cadence:
 *   - `60s` when any watched market is active (`REGULAR`/`PRE`/`POST`/crypto)
 *     OR there are unacknowledged catalyst alerts.
 *   - `300s` otherwise (markets closed, no open alerts, or empty watchlist).
 */

import { createHash } from 'node:crypto'
import { defineRefreshTask, type HttpClient } from '@moumantai/app'
import { and, desc, eq, gte, inArray } from 'drizzle-orm'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import {
  catalyst_alerts,
  macro_snapshots,
  watchlist_items,
  type WatchlistItemRow,
} from '../schema.ts'
import { fetchYahooHeadlines, fetchYahooQuote } from '../sources/yahoo.ts'
import {
  fetchMacroSnapshots,
  fetchOptionalFinnhubEarnings,
  type ParsedMacroSnapshot,
} from '../sources/macro.ts'
import {
  formatPrice,
  formatSignedPct,
  normalizeSymbol,
  truncateCatalyst,
} from '../lib/format.ts'

export const ALERT_DEDUP_WINDOW_MS = 4 * 60 * 60 * 1000 // 4 hours
const ACTIVE_MARKET_STATES = new Set(['REGULAR', 'PRE', 'PREPRE', 'POST', 'POSTPOST'])

export interface RunRefreshQuotesOptions {
  db: BetterSQLite3Database
  http: HttpClient
  signal?: AbortSignal
  /** Optional subset of symbols to refresh. Default: all watchlist items. */
  symbols?: readonly string[]
  /** Override current timestamp (ms) for deterministic unit tests. */
  nowMs?: number
  /** Optional Finnhub API key for stock earnings calendar enrichment. */
  finnhubApiKey?: string | null
  /** Skip macro refresh when refreshing a single symbol if desired (default false on full sync). */
  skipMacro?: boolean
}

export interface SymbolRefreshOutcome {
  symbol: string
  ok: boolean
  price?: number
  change_pct?: number | null
  alert_triggered?: boolean
  error?: string
}

export interface RunRefreshQuotesResult {
  refreshed: number
  failed: number
  alerts_triggered: number
  macro_updated: number
  nextRun: string
  fingerprint: string
  per_symbol: SymbolRefreshOutcome[]
}

/**
 * Check whether an alert for `symbol` already fired within the 4-hour dedup window.
 */
export function hasRecentAlertForSymbol(
  db: BetterSQLite3Database,
  symbol: string,
  nowMs: number,
): boolean {
  const cutoffIso = new Date(nowMs - ALERT_DEDUP_WINDOW_MS).toISOString()
  const recent = db
    .select({ id: catalyst_alerts.id })
    .from(catalyst_alerts)
    .where(and(eq(catalyst_alerts.symbol, symbol), gte(catalyst_alerts.triggered_at, cutoffIso)))
    .orderBy(desc(catalyst_alerts.triggered_at))
    .get()
  return recent !== undefined
}

/**
 * Determine adaptive cadence (`60s` when market active or open alerts exist, `300s` otherwise).
 */
export function computeNextRun(
  items: readonly Pick<WatchlistItemRow, 'asset_type' | 'market_state'>[],
  openAlertCount: number,
): string {
  if (openAlertCount > 0) return '60s'
  for (const item of items) {
    if (item.asset_type === 'crypto') return '60s'
    const state = (item.market_state ?? '').toUpperCase()
    if (ACTIVE_MARKET_STATES.has(state)) return '60s'
  }
  return '300s'
}

/** Upsert parsed macro snapshots (`SPY`, `QQQ`, `FNG`) cleanly. */
export function upsertMacroSnapshots(
  db: BetterSQLite3Database,
  snapshots: readonly ParsedMacroSnapshot[],
  nowIso: string,
): number {
  let count = 0
  for (const snap of snapshots) {
    const existing = db
      .select({ id: macro_snapshots.id })
      .from(macro_snapshots)
      .where(eq(macro_snapshots.key, snap.key))
      .get()

    if (existing) {
      db.update(macro_snapshots)
        .set({
          label: snap.label,
          value_text: snap.value_text,
          change_pct: snap.change_pct,
          direction: snap.direction,
          updatedAt: nowIso,
        })
        .where(eq(macro_snapshots.id, existing.id))
        .run()
    } else {
      db.insert(macro_snapshots)
        .values({
          key: snap.key,
          label: snap.label,
          value_text: snap.value_text,
          change_pct: snap.change_pct,
          direction: snap.direction,
        })
        .run()
    }
    count += 1
  }
  return count
}

/**
 * Run one quote-refresh, macro-snapshot, & catalyst-alert evaluation pass.
 *
 * Gracefully preserves last cached quotes on HTTP failures and never throws
 * unhandled exceptions.
 */
export async function runRefreshQuotes(
  opts: RunRefreshQuotesOptions,
): Promise<RunRefreshQuotesResult> {
  const nowMs = opts.nowMs ?? Date.now()
  const nowIso = new Date(nowMs).toISOString()

  const normalizedFilter = opts.symbols?.map(normalizeSymbol).filter((s) => s.length > 0)
  const isFullRefresh = !normalizedFilter || normalizedFilter.length === 0
  const items = !isFullRefresh
    ? opts.db
        .select()
        .from(watchlist_items)
        .where(inArray(watchlist_items.symbol, normalizedFilter))
        .all()
    : opts.db.select().from(watchlist_items).all()

  // Best-effort macro context refresh (SPY, QQQ, Crypto Fear & Greed)
  let macroUpdated = 0
  const shouldFetchMacro = !opts.skipMacro && isFullRefresh && !opts.signal?.aborted
  const macroPromise = shouldFetchMacro
    ? fetchMacroSnapshots(opts.http, opts.signal).catch(() => [] as ParsedMacroSnapshot[])
    : Promise.resolve([] as ParsedMacroSnapshot[])

  if (items.length === 0) {
    const macroSnaps = await macroPromise
    if (macroSnaps.length > 0) {
      macroUpdated = upsertMacroSnapshots(opts.db, macroSnaps, nowIso)
    }
    const openAlerts = opts.db
      .select({ id: catalyst_alerts.id })
      .from(catalyst_alerts)
      .where(eq(catalyst_alerts.acknowledged, 0))
      .all()
    const nextRun = computeNextRun([], openAlerts.length)
    return {
      refreshed: 0,
      failed: 0,
      alerts_triggered: 0,
      macro_updated: macroUpdated,
      nextRun,
      fingerprint: createHash('sha1').update(`empty:${openAlerts.length}:${macroUpdated}`).digest('hex'),
      per_symbol: [],
    }
  }

  let refreshed = 0
  let failed = 0
  let alertsTriggered = 0
  const perSymbol: SymbolRefreshOutcome[] = []

  // Fetch quotes concurrently; each symbol is isolated so one failure never aborts the batch.
  const [quoteResults, macroSnaps] = await Promise.all([
    Promise.all(
      items.map(async (item) => {
        if (opts.signal?.aborted) {
          return { item, quote: null, error: 'Refresh aborted' }
        }
        const res = await fetchYahooQuote(opts.http, item.symbol, opts.signal)
        return { item, quote: res.quote, error: res.error }
      }),
    ),
    macroPromise,
  ])

  if (macroSnaps.length > 0) {
    macroUpdated = upsertMacroSnapshots(opts.db, macroSnaps, nowIso)
  }

  const finnhubKey = opts.finnhubApiKey?.trim() ?? ''

  for (const { item, quote, error } of quoteResults) {
    if (!quote) {
      failed += 1
      perSymbol.push({
        symbol: item.symbol,
        ok: false,
        error: error ?? 'Failed to fetch quote',
      })
      continue
    }

    refreshed += 1
    let alertTriggered = false
    let nextCatalystSummary = item.catalyst_summary
    let nextCatalystBulletsJson = item.catalyst_bullets_json
    let nextThesisStatus = item.thesis_status
    let nextEarningsDate = item.next_earnings_date

    const threshold = Number.isFinite(item.alert_threshold_pct) ? item.alert_threshold_pct : 3.0
    const changePct = quote.changePct

    if (
      changePct != null &&
      Number.isFinite(changePct) &&
      threshold > 0 &&
      Math.abs(changePct) >= threshold &&
      !hasRecentAlertForSymbol(opts.db, item.symbol, nowMs)
    ) {
      // Best-effort news headlines (up to 3); never fails quote refresh if Yahoo search is rate-limited.
      const headlines = opts.signal?.aborted
        ? []
        : await fetchYahooHeadlines(opts.http, item.symbol, opts.signal, 3)

      const topHeadline = headlines[0]
      const fallbackHeadline = `${item.symbol} moved ${formatSignedPct(changePct)} to ${formatPrice(quote.price, quote.currency)}`
      const headline = topHeadline?.title ?? fallbackHeadline
      nextCatalystSummary = truncateCatalyst(topHeadline?.shortSummary ?? headline)

      if (headlines.length > 0) {
        nextCatalystBulletsJson = JSON.stringify(
          headlines.slice(0, 3).map((h) => truncateCatalyst(h.title, 100)),
        )
      }

      const thesisImpact = item.thesis_status === 'broken' ? 'broken' : 'watch'
      // Keep watchlist thesis_status aligned with triggered catalyst alert impact
      if (item.thesis_status === 'intact') {
        nextThesisStatus = 'watch'
      }

      opts.db
        .insert(catalyst_alerts)
        .values({
          symbol: item.symbol,
          change_pct: changePct,
          price: quote.price,
          headline,
          thesis_impact: thesisImpact,
          acknowledged: 0,
          triggered_at: nowIso,
        })
        .run()

      alertTriggered = true
      alertsTriggered += 1
    }

    // Optional Finnhub earnings calendar enrichment for equities when key is configured
    if (
      finnhubKey.length > 0 &&
      item.asset_type === 'stock' &&
      !nextEarningsDate &&
      !opts.signal?.aborted
    ) {
      const earnings = await fetchOptionalFinnhubEarnings(
        opts.http,
        finnhubKey,
        item.symbol,
        nowMs,
        opts.signal,
      )
      if (earnings) nextEarningsDate = earnings
    }

    // Update quote fields while preserving user-authored thesis/shares/cost.
    // Fill display name if the current name is still just the raw ticker symbol.
    const nextName =
      item.name === item.symbol && quote.name !== item.symbol ? quote.name : item.name

    opts.db
      .update(watchlist_items)
      .set({
        name: nextName,
        thesis_status: nextThesisStatus,
        price: quote.price,
        prev_close: quote.prevClose,
        change_pct: quote.changePct,
        market_state: quote.marketState,
        catalyst_summary: nextCatalystSummary,
        catalyst_bullets_json: nextCatalystBulletsJson,
        sparkline: quote.sparkline ?? item.sparkline,
        day_low: quote.dayLow ?? item.day_low,
        day_high: quote.dayHigh ?? item.day_high,
        week52_low: quote.week52Low ?? item.week52_low,
        week52_high: quote.week52High ?? item.week52_high,
        volume: quote.volume ?? item.volume,
        avg_volume: quote.avgVolume ?? item.avg_volume,
        ext_price: quote.extPrice,
        ext_change_pct: quote.extChangePct,
        ext_label: quote.extLabel,
        next_earnings_date: nextEarningsDate,
        quote_updated_at: nowIso,
      })
      .where(eq(watchlist_items.id, item.id))
      .run()

    perSymbol.push({
      symbol: item.symbol,
      ok: true,
      price: quote.price,
      change_pct: quote.changePct,
      alert_triggered: alertTriggered,
    })
  }

  // Re-read current watchlist, macro snapshots & open alerts for adaptive cadence & fingerprint.
  const latestItems = opts.db.select().from(watchlist_items).all()
  const latestMacro = opts.db.select().from(macro_snapshots).all()
  const openAlerts = opts.db
    .select({ id: catalyst_alerts.id })
    .from(catalyst_alerts)
    .where(eq(catalyst_alerts.acknowledged, 0))
    .all()

  const nextRun = computeNextRun(latestItems, openAlerts.length)
  const fpPayload = latestItems
    .map((r) => [
      r.symbol,
      r.price,
      r.change_pct,
      r.market_state,
      r.catalyst_summary,
      r.sparkline,
      r.ext_price,
    ])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
  const macroFp = latestMacro
    .map((m) => [m.key, m.value_text])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
  const fingerprint = createHash('sha1')
    .update(JSON.stringify({ items: fpPayload, macro: macroFp, openAlerts: openAlerts.length }))
    .digest('hex')

  return {
    refreshed,
    failed,
    alerts_triggered: alertsTriggered,
    macro_updated: macroUpdated,
    nextRun,
    fingerprint,
    per_symbol: perSymbol,
  }
}

export default defineRefreshTask({
  id: 'refresh_quotes',
  every: '5m',
  mountedOnly: false,
  warmup: true,
  run: async (ctx) => {
    // Gracefully no-op when `http` capability is not granted.
    if (!ctx.http) return {}
    let finnhubApiKey: string | null = null
    try {
      const candidate = ctx.secrets.get('FINNHUB_API_KEY')
      if (typeof candidate === 'string' && candidate.trim().length > 0) {
        finnhubApiKey = candidate.trim()
      }
    } catch {
      // Completely optional — app operates with zero API keys by default.
    }

    try {
      const result = await runRefreshQuotes({
        db: ctx.db,
        http: ctx.http,
        signal: ctx.signal,
        finnhubApiKey,
      })
      return {
        nextRun: result.nextRun,
        fingerprint: result.fingerprint,
      }
    } catch {
      // Never throw unhandled errors in refresh tasks; preserve cached quotes.
      return { nextRun: '300s' }
    }
  },
})
