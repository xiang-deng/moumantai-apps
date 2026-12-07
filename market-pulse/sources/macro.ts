/**
 * Macro benchmarks & optional earnings data source (zero required API keys).
 *
 * - `SPY` & `QQQ`: fetched via Yahoo Finance public v8 chart endpoint.
 * - `FNG`: Alternative.me Crypto Fear & Greed Index (`https://api.alternative.me/fng/?limit=1`),
 *   completely free and zero-key, best-effort (never fails quote refresh).
 * - Optional Finnhub earnings calendar lookup when `FINNHUB_API_KEY` is configured
 *   in secrets (completely optional — never required for activation).
 */

import type { HttpClient } from '@moumantai/app'
import type { MacroDirection } from '../schema.ts'
import { formatCompactArrowPct } from '../lib/format.ts'
import { fetchYahooQuote } from './yahoo.ts'

export const FEAR_GREED_URL = 'https://api.alternative.me/fng/?limit=1'

export interface ParsedMacroSnapshot {
  key: 'SPY' | 'QQQ' | 'FNG'
  label: string
  value_text: string
  change_pct: number | null
  direction: MacroDirection
}

export interface ParsedFearGreed {
  value: number
  classification: string
  valueText: string
  direction: MacroDirection
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val !== null && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null
}

/** Parse Alternative.me Crypto Fear & Greed response (`{ data: [{ value, value_classification }] }`). */
export function parseFearGreedResponse(payload: unknown): ParsedFearGreed | null {
  const root = asRecord(payload)
  if (!root || !Array.isArray(root['data']) || root['data'].length === 0) return null

  const first = asRecord(root['data'][0])
  if (!first) return null

  const rawVal = first['value']
  const num = typeof rawVal === 'number' ? rawVal : typeof rawVal === 'string' ? Number(rawVal) : NaN
  if (!Number.isFinite(num) || num < 0 || num > 100) return null

  const value = Math.round(num)
  const classification =
    typeof first['value_classification'] === 'string' && first['value_classification'].trim().length > 0
      ? first['value_classification'].trim()
      : value >= 55
        ? 'Greed'
        : value <= 45
          ? 'Fear'
          : 'Neutral'

  const direction: MacroDirection = value >= 55 ? 'up' : value <= 45 ? 'down' : 'flat'
  return {
    value,
    classification,
    valueText: `${value}`,
    direction,
  }
}

/** Best-effort fetch of Alternative.me Crypto Fear & Greed index. Never throws. */
export async function fetchFearGreed(
  http: HttpClient,
  signal?: AbortSignal,
): Promise<ParsedFearGreed | null> {
  try {
    const res = await http.fetch(FEAR_GREED_URL, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      timeoutMs: 6_000,
      retries: 1,
      ...(signal ? { signal } : {}),
    })
    if (!res.ok) return null
    const json: unknown = await res.json()
    return parseFearGreedResponse(json)
  } catch {
    return null
  }
}

function directionFromPct(pct: number | null): MacroDirection {
  if (pct == null || !Number.isFinite(pct) || Math.abs(pct) < 0.05) return 'flat'
  return pct > 0 ? 'up' : 'down'
}

/** Fetch `SPY`, `QQQ`, and Crypto `FNG` snapshots in parallel. Best-effort per item. */
export async function fetchMacroSnapshots(
  http: HttpClient,
  signal?: AbortSignal,
): Promise<ParsedMacroSnapshot[]> {
  const [spyRes, qqqRes, fngRes] = await Promise.all([
    fetchYahooQuote(http, 'SPY', signal),
    fetchYahooQuote(http, 'QQQ', signal),
    fetchFearGreed(http, signal),
  ])

  const snapshots: ParsedMacroSnapshot[] = []

  if (spyRes.quote) {
    snapshots.push({
      key: 'SPY',
      label: 'SPY',
      value_text: formatCompactArrowPct(spyRes.quote.changePct),
      change_pct: spyRes.quote.changePct,
      direction: directionFromPct(spyRes.quote.changePct),
    })
  }

  if (qqqRes.quote) {
    snapshots.push({
      key: 'QQQ',
      label: 'QQQ',
      value_text: formatCompactArrowPct(qqqRes.quote.changePct),
      change_pct: qqqRes.quote.changePct,
      direction: directionFromPct(qqqRes.quote.changePct),
    })
  }

  if (fngRes) {
    snapshots.push({
      key: 'FNG',
      label: 'F&G',
      value_text: fngRes.valueText,
      change_pct: fngRes.value,
      direction: fngRes.direction,
    })
  }

  return snapshots
}

/** Parse Finnhub `/api/v1/calendar/earnings` JSON to extract the earliest upcoming date (YYYY-MM-DD). */
export function parseFinnhubEarningsResponse(payload: unknown, symbol: string): string | null {
  const root = asRecord(payload)
  if (!root || !Array.isArray(root['earningsCalendar'])) return null

  const target = symbol.trim().toUpperCase()
  const dates: string[] = []
  for (const item of root['earningsCalendar']) {
    const rec = asRecord(item)
    if (!rec) continue
    const sym = typeof rec['symbol'] === 'string' ? rec['symbol'].trim().toUpperCase() : ''
    const date = typeof rec['date'] === 'string' ? rec['date'].trim() : ''
    if (sym === target && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      dates.push(date)
    }
  }
  dates.sort()
  return dates[0] ?? null
}

/**
 * Optional Finnhub earnings calendar lookup. Runs ONLY when a non-empty API key
 * is supplied; always fails soft and returns null on any error.
 */
export async function fetchOptionalFinnhubEarnings(
  http: HttpClient,
  apiKey: string,
  symbol: string,
  nowMs: number = Date.now(),
  signal?: AbortSignal,
): Promise<string | null> {
  const trimmedKey = apiKey.trim()
  if (!trimmedKey) return null

  const from = new Date(nowMs).toISOString().slice(0, 10)
  const to = new Date(nowMs + 90 * 86_400_000).toISOString().slice(0, 10)
  const url =
    `https://finnhub.io/api/v1/calendar/earnings?symbol=${encodeURIComponent(symbol)}` +
    `&from=${from}&to=${to}&token=${encodeURIComponent(trimmedKey)}`

  try {
    const res = await http.fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      timeoutMs: 6_000,
      retries: 1,
      ...(signal ? { signal } : {}),
    })
    if (!res.ok) return null
    const json: unknown = await res.json()
    return parseFinnhubEarningsResponse(json, symbol)
  } catch {
    return null
  }
}
