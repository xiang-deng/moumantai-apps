/**
 * Yahoo Finance public market data source (zero API keys, v0.3).
 *
 * Endpoints:
 *   - Chart/Quote: `https://query1.finance.yahoo.com/v8/finance/chart/{SYMBOL}?interval=1d&range=1mo`
 *   - Search/News: `https://query1.finance.yahoo.com/v1/finance/search?q={SYMBOL}&newsCount=3`
 *
 * Extracts sparklines (`▁▂▃▄▅▆▇█`), day & 52-week ranges, volume & relative
 * volume, and pre/post-market extended hours directly from Yahoo's free chart
 * metadata without requiring any paid keys.
 */

import type { HttpClient } from '@moumantai/app'
import type { AssetType } from '../schema.ts'
import { normalizeSymbol, truncateCatalyst } from '../lib/format.ts'

export const YAHOO_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const YAHOO_HEADERS: Record<string, string> = {
  'User-Agent': YAHOO_USER_AGENT,
  Accept: 'application/json',
}

const SPARK_BLOCKS = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'] as const

export interface YahooQuote {
  symbol: string
  name: string
  assetType: AssetType
  currency: string
  price: number
  prevClose: number | null
  changePct: number | null
  marketState: string | null
  regularMarketTime: string | null
  sparkline: string | null
  dayLow: number | null
  dayHigh: number | null
  week52Low: number | null
  week52High: number | null
  volume: number | null
  avgVolume: number | null
  extPrice: number | null
  extChangePct: number | null
  extLabel: 'PM' | 'AH' | null
}

export interface YahooHeadline {
  title: string
  shortSummary: string
  publisher: string | null
  publishedAt: string | null
}

export function yahooChartUrl(symbol: string): string {
  const sym = normalizeSymbol(symbol)
  return `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1d&range=1mo`
}

export function yahooSearchUrl(symbol: string, newsCount = 3): string {
  const sym = normalizeSymbol(symbol)
  return `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(sym)}&newsCount=${newsCount}`
}

/**
 * Convert a numeric close-price series into a crisp Unicode sparkline (`▁▂▃▄▅▆▇█`).
 *
 * - Filters out non-finite values.
 * - Downsamples cleanly to `width` points (default 8) while preserving start & end.
 * - Flat-safe: constant series emits mid-height bars (`▄▄▄...`) instead of NaN.
 */
export function buildSparkline(values: readonly number[], width = 8): string {
  const clean = values.filter((n) => Number.isFinite(n))
  if (clean.length === 0 || width <= 0) return ''

  let sampled: number[]
  if (clean.length <= width) {
    sampled = clean
  } else if (width === 1) {
    sampled = [clean[clean.length - 1]!]
  } else {
    sampled = []
    const step = (clean.length - 1) / (width - 1)
    for (let i = 0; i < width; i += 1) {
      const idx = Math.min(clean.length - 1, Math.round(i * step))
      sampled.push(clean[idx]!)
    }
  }

  let min = Infinity
  let max = -Infinity
  for (const v of sampled) {
    if (v < min) min = v
    if (v > max) max = v
  }

  const span = max - min
  if (span <= 0) {
    return '▄'.repeat(sampled.length)
  }

  const maxIdx = SPARK_BLOCKS.length - 1
  return sampled
    .map((v) => {
      const idx = Math.max(0, Math.min(maxIdx, Math.round(((v - min) / span) * maxIdx)))
      return SPARK_BLOCKS[idx]!
    })
    .join('')
}

/** Infer asset type from Yahoo's `instrumentType` plus ticker suffix heuristics. */
export function inferAssetType(symbol: string, instrumentType?: string | null): AssetType {
  const upperType = (instrumentType ?? '').toUpperCase()
  if (upperType === 'CRYPTOCURRENCY') return 'crypto'
  if (upperType === 'ETF') return 'etf'
  const sym = normalizeSymbol(symbol)
  if (/-(USD|EUR|GBP|BTC|ETH|USDT)$/.test(sym)) return 'crypto'
  return 'stock'
}

/** Compute percentage change safely; returns null if prevClose is missing or zero. */
export function computeChangePct(price: number, prevClose: number | null): number | null {
  if (!Number.isFinite(price) || prevClose == null || !Number.isFinite(prevClose) || prevClose <= 0) {
    return null
  }
  return ((price - prevClose) / prevClose) * 100
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val !== null && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null
}

function finiteNumber(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null
}

function positiveNumber(val: unknown): number | null {
  const n = finiteNumber(val)
  return n != null && n > 0 ? n : null
}

function nonEmptyString(val: unknown): string | null {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null
}

function extractValidCloses(resultObj: Record<string, unknown>): number[] {
  const indicators = asRecord(resultObj['indicators'])
  const quotes = indicators && Array.isArray(indicators['quote']) ? indicators['quote'] : null
  const firstQuote = quotes && quotes.length > 0 ? asRecord(quotes[0]) : null
  const rawCloses = firstQuote && Array.isArray(firstQuote['close']) ? firstQuote['close'] : null
  if (!rawCloses) return []

  const valid: number[] = []
  for (const c of rawCloses) {
    const n = positiveNumber(c)
    if (n != null) valid.push(n)
  }
  return valid
}

function extractValidVolumes(resultObj: Record<string, unknown>): number[] {
  const indicators = asRecord(resultObj['indicators'])
  const quotes = indicators && Array.isArray(indicators['quote']) ? indicators['quote'] : null
  const firstQuote = quotes && quotes.length > 0 ? asRecord(quotes[0]) : null
  const rawVols = firstQuote && Array.isArray(firstQuote['volume']) ? firstQuote['volume'] : null
  if (!rawVols) return []

  const valid: number[] = []
  for (const v of rawVols) {
    const n = positiveNumber(v)
    if (n != null) valid.push(n)
  }
  return valid
}

/**
 * Extract the previous trading session close from Yahoo v8 chart payload.
 *
 * Prefers `meta.previousClose`, then the penultimate valid close in
 * `indicators.quote[0].close`, and finally falls back to `meta.chartPreviousClose`.
 */
function extractPrevClose(meta: Record<string, unknown>, validCloses: readonly number[]): number | null {
  const directPrev = positiveNumber(meta['previousClose'])
  if (directPrev != null) return directPrev

  if (validCloses.length >= 2) {
    const penultimate = validCloses[validCloses.length - 2]
    if (penultimate != null) return penultimate
  }

  return positiveNumber(meta['chartPreviousClose'])
}

function extractExtendedHours(
  meta: Record<string, unknown>,
  marketState: string | null,
  regularPrice: number,
): { extPrice: number | null; extChangePct: number | null; extLabel: 'PM' | 'AH' | null } {
  const upper = (marketState ?? '').toUpperCase()
  const prePrice = positiveNumber(meta['preMarketPrice'])
  const prePct = finiteNumber(meta['preMarketChangePercent'])
  const postPrice = positiveNumber(meta['postMarketPrice'])
  const postPct = finiteNumber(meta['postMarketChangePercent'])

  if ((upper === 'PRE' || upper === 'PREPRE') && prePrice != null) {
    return {
      extPrice: prePrice,
      extChangePct: prePct ?? computeChangePct(prePrice, regularPrice),
      extLabel: 'PM',
    }
  }
  if ((upper === 'POST' || upper === 'POSTPOST' || upper === 'CLOSED') && postPrice != null) {
    return {
      extPrice: postPrice,
      extChangePct: postPct ?? computeChangePct(postPrice, regularPrice),
      extLabel: 'AH',
    }
  }
  if (prePrice != null && upper !== 'REGULAR') {
    return {
      extPrice: prePrice,
      extChangePct: prePct ?? computeChangePct(prePrice, regularPrice),
      extLabel: 'PM',
    }
  }
  return { extPrice: null, extChangePct: null, extLabel: null }
}

/** Parse a Yahoo Finance v8 chart JSON payload into a rich normalized quote, or null on invalid data. */
export function parseYahooChartResponse(payload: unknown, requestedSymbol: string): YahooQuote | null {
  const root = asRecord(payload)
  const chart = root ? asRecord(root['chart']) : null
  if (!chart || chart['error'] != null) return null

  const results = Array.isArray(chart['result']) ? chart['result'] : null
  if (!results || results.length === 0) return null

  const first = asRecord(results[0])
  if (!first) return null
  const meta = asRecord(first['meta'])
  if (!meta) return null

  const price = finiteNumber(meta['regularMarketPrice'])
  if (price == null || price < 0) return null

  const symbol = normalizeSymbol(nonEmptyString(meta['symbol']) ?? requestedSymbol)
  const name =
    nonEmptyString(meta['shortName']) ??
    nonEmptyString(meta['longName']) ??
    symbol
  const currency = nonEmptyString(meta['currency']) ?? 'USD'
  const marketState = nonEmptyString(meta['marketState'])
  const instrumentType = nonEmptyString(meta['instrumentType'])
  const assetType = inferAssetType(symbol, instrumentType)

  const validCloses = extractValidCloses(first)
  const prevClose = extractPrevClose(meta, validCloses)
  const changePct = computeChangePct(price, prevClose)

  const sparkSeries = validCloses.length >= 2 ? validCloses : prevClose != null ? [prevClose, price] : []
  const sparkline = sparkSeries.length >= 2 ? buildSparkline(sparkSeries, 8) : null

  const dayLow = positiveNumber(meta['regularMarketDayLow'])
  const dayHigh = positiveNumber(meta['regularMarketDayHigh'])
  const week52Low = positiveNumber(meta['fiftyTwoWeekLow'])
  const week52High = positiveNumber(meta['fiftyTwoWeekHigh'])

  const volume = positiveNumber(meta['regularMarketVolume'])
  let avgVolume =
    positiveNumber(meta['averageDailyVolume10Day']) ??
    positiveNumber(meta['averageDailyVolume3Month'])
  if (avgVolume == null) {
    // Fallback: compute mean historical daily volume from chart bars if present
    const vols = extractValidVolumes(first)
    if (vols.length >= 3) {
      const hist = vols.slice(0, -1)
      avgVolume = hist.reduce((acc, v) => acc + v, 0) / hist.length
    }
  }

  const ext = extractExtendedHours(meta, marketState, price)

  const rawTime = finiteNumber(meta['regularMarketTime'])
  const regularMarketTime = rawTime != null && rawTime > 0
    ? new Date(rawTime * 1000).toISOString()
    : null

  return {
    symbol,
    name,
    assetType,
    currency,
    price,
    prevClose,
    changePct,
    marketState,
    regularMarketTime,
    sparkline,
    dayLow,
    dayHigh,
    week52Low,
    week52High,
    volume,
    avgVolume,
    extPrice: ext.extPrice,
    extChangePct: ext.extChangePct,
    extLabel: ext.extLabel,
  }
}

/** Parse up to `limit` valid news headlines from Yahoo Finance v1 search payload. */
export function parseYahooSearchHeadlines(payload: unknown, limit = 3): YahooHeadline[] {
  const root = asRecord(payload)
  if (!root || !Array.isArray(root['news'])) return []

  const out: YahooHeadline[] = []
  for (const rawItem of root['news']) {
    if (out.length >= limit) break
    const item = asRecord(rawItem)
    if (!item) continue
    const title = nonEmptyString(item['title'])
    if (!title) continue
    const publisher = nonEmptyString(item['publisher'])
    const rawTime = finiteNumber(item['providerPublishTime'])
    const publishedAt = rawTime != null && rawTime > 0
      ? new Date(rawTime * 1000).toISOString()
      : null
    out.push({
      title,
      shortSummary: truncateCatalyst(title),
      publisher,
      publishedAt,
    })
  }
  return out
}

/** Parse Yahoo Finance v1 search JSON payload and return the top valid news headline, or null. */
export function parseYahooSearchHeadline(payload: unknown): YahooHeadline | null {
  return parseYahooSearchHeadlines(payload, 1)[0] ?? null
}

/** Fetch a single ticker quote from Yahoo Finance v8 chart endpoint. Returns null on any error. */
export async function fetchYahooQuote(
  http: HttpClient,
  symbol: string,
  signal?: AbortSignal,
): Promise<{ quote: YahooQuote | null; error?: string }> {
  const url = yahooChartUrl(symbol)
  try {
    const res = await http.fetch(url, {
      method: 'GET',
      headers: YAHOO_HEADERS,
      timeoutMs: 8_000,
      retries: 2,
      ...(signal ? { signal } : {}),
    })
    if (!res.ok) {
      return { quote: null, error: `Yahoo Finance HTTP ${res.status} for ${symbol}` }
    }
    const json: unknown = await res.json()
    const quote = parseYahooChartResponse(json, symbol)
    if (!quote) {
      return { quote: null, error: `No valid quote data returned for ${symbol}` }
    }
    return { quote }
  } catch (err) {
    return {
      quote: null,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

/** Best-effort fetch of top catalyst news headlines for a ticker. Never throws. */
export async function fetchYahooHeadlines(
  http: HttpClient,
  symbol: string,
  signal?: AbortSignal,
  limit = 3,
): Promise<YahooHeadline[]> {
  const url = yahooSearchUrl(symbol, limit)
  try {
    const res = await http.fetch(url, {
      method: 'GET',
      headers: YAHOO_HEADERS,
      timeoutMs: 6_000,
      retries: 1,
      ...(signal ? { signal } : {}),
    })
    if (!res.ok) return []
    const json: unknown = await res.json()
    return parseYahooSearchHeadlines(json, limit)
  } catch {
    return []
  }
}

/** Best-effort fetch of top catalyst news headline for a ticker. Never throws. */
export async function fetchYahooHeadline(
  http: HttpClient,
  symbol: string,
  signal?: AbortSignal,
): Promise<YahooHeadline | null> {
  const list = await fetchYahooHeadlines(http, symbol, signal, 1)
  return list[0] ?? null
}
