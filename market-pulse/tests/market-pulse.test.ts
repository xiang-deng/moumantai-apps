import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { HttpClient, ToolContext } from '@moumantai/app'
import { enforceFaceValidation, validateFaceComponents } from '@moumantai/app/face-validation'

import app from '../index.ts'
import { catalyst_alerts, macro_snapshots, watchlist_items, type WatchlistItemRow } from '../schema.ts'
import {
  compactSymbol,
  computeAllocationBreakdown,
  computeRangePercent,
  formatArrowPct,
  formatCompactArrowPct,
  formatCompactUsd,
  formatEarningsCountdown,
  formatExtendedHours,
  formatRelativeVolume,
  thesisStatusIcon,
} from '../lib/format.ts'
import {
  buildSparkline,
  computeChangePct,
  inferAssetType,
  parseYahooChartResponse,
  parseYahooSearchHeadline,
  parseYahooSearchHeadlines,
} from '../sources/yahoo.ts'
import {
  parseFearGreedResponse,
  parseFinnhubEarningsResponse,
} from '../sources/macro.ts'
import {
  ALERT_DEDUP_WINDOW_MS,
  computeNextRun,
  runRefreshQuotes,
} from '../refresh-tasks/refresh-quotes.ts'
import addTicker from '../tools/add-ticker.ts'
import removeTicker from '../tools/remove-ticker.ts'
import updateThesis from '../tools/update-thesis.ts'
import listWatchlist from '../tools/list-watchlist.ts'
import refreshQuotesTool from '../tools/refresh-quotes.ts'
import ackAlert from '../tools/ack-alert.ts'
import ackAllAlerts from '../tools/ack-all-alerts.ts'
import seedStarterWatchlist from '../tools/seed-starter-watchlist.ts'

import { resolve as resolvePulse } from '../faces/pulse/pulse.resolve.ts'
import { resolve as resolveTicker } from '../faces/ticker/ticker.resolve.ts'
import { resolve as resolveAlerts } from '../faces/alerts/alerts.resolve.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DRIZZLE_DIR = path.resolve(__dirname, '../drizzle')

function createTestDb() {
  const sqlite = new Database(':memory:')
  sqlite.pragma('foreign_keys = ON')

  const sqlFiles = fs
    .readdirSync(DRIZZLE_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort()

  for (const file of sqlFiles) {
    const raw = fs.readFileSync(path.join(DRIZZLE_DIR, file), 'utf8')
    const statements = raw
      .split('--> statement-breakpoint')
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
    for (const stmt of statements) {
      sqlite.exec(stmt)
    }
  }

  return { sqlite, db: drizzle(sqlite) }
}

function makeToolCtx(
  db: ReturnType<typeof createTestDb>['db'],
  http?: HttpClient,
): ToolContext {
  const noopKv = {
    get: () => undefined,
    put: async () => {},
    update: async () => {},
    delete: async () => {},
  }
  return {
    db,
    kv: noopKv,
    settings: {},
    context: {},
    setContext: async () => {},
    secrets: {
      get: () => {
        throw new Error('no secrets')
      },
    },
    ...(http ? { http } : {}),
    signal: new AbortController().signal,
    scope: 'app:market-pulse',
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function yahooChartPayload(opts: {
  symbol: string
  shortName?: string
  instrumentType?: string
  price: number
  previousClose?: number
  chartPreviousClose?: number
  closes?: number[]
  marketState?: string
  dayLow?: number
  dayHigh?: number
  week52Low?: number
  week52High?: number
  volume?: number
  avgVolume10d?: number
  preMarketPrice?: number
  preMarketChangePercent?: number
  postMarketPrice?: number
  postMarketChangePercent?: number
}) {
  return {
    chart: {
      result: [
        {
          meta: {
            currency: 'USD',
            symbol: opts.symbol,
            shortName: opts.shortName ?? opts.symbol,
            instrumentType: opts.instrumentType ?? 'EQUITY',
            regularMarketPrice: opts.price,
            ...(opts.previousClose !== undefined ? { previousClose: opts.previousClose } : {}),
            ...(opts.chartPreviousClose !== undefined
              ? { chartPreviousClose: opts.chartPreviousClose }
              : {}),
            ...(opts.dayLow !== undefined ? { regularMarketDayLow: opts.dayLow } : {}),
            ...(opts.dayHigh !== undefined ? { regularMarketDayHigh: opts.dayHigh } : {}),
            ...(opts.week52Low !== undefined ? { fiftyTwoWeekLow: opts.week52Low } : {}),
            ...(opts.week52High !== undefined ? { fiftyTwoWeekHigh: opts.week52High } : {}),
            ...(opts.volume !== undefined ? { regularMarketVolume: opts.volume } : {}),
            ...(opts.avgVolume10d !== undefined ? { averageDailyVolume10Day: opts.avgVolume10d } : {}),
            ...(opts.preMarketPrice !== undefined ? { preMarketPrice: opts.preMarketPrice } : {}),
            ...(opts.preMarketChangePercent !== undefined
              ? { preMarketChangePercent: opts.preMarketChangePercent }
              : {}),
            ...(opts.postMarketPrice !== undefined ? { postMarketPrice: opts.postMarketPrice } : {}),
            ...(opts.postMarketChangePercent !== undefined
              ? { postMarketChangePercent: opts.postMarketChangePercent }
              : {}),
            marketState: opts.marketState ?? 'REGULAR',
            regularMarketTime: 1733259600,
          },
          indicators: {
            quote: [
              {
                close:
                  opts.closes ?? [
                    opts.previousClose ?? opts.chartPreviousClose ?? opts.price,
                    opts.price,
                  ],
              },
            ],
          },
        },
      ],
      error: null,
    },
  }
}

describe('Market Pulse v0.3 — Sparklines, ranges, arrows, allocation & macro parsers', () => {
  it('builds Unicode sparklines cleanly including flat-safe and downsampled series', () => {
    expect(buildSparkline([10, 20, 30, 40, 50, 60, 70, 80])).toBe('▁▂▃▄▅▆▇█')
    expect(buildSparkline([100, 100, 100, 100])).toBe('▄▄▄▄')
    expect(buildSparkline([])).toBe('')
    const longSeries = Array.from({ length: 22 }, (_, i) => 100 + i * 2)
    const downsampled = buildSparkline(longSeries, 8)
    expect(downsampled).toHaveLength(8)
    expect(downsampled.startsWith('▁')).toBe(true)
    expect(downsampled.endsWith('█')).toBe(true)
  })

  it('computes range percentages, monochrome arrows, relative volume, extended hours & earnings countdown', () => {
    expect(computeRangePercent(140, 100, 150)).toBe(80)
    expect(computeRangePercent(160, 100, 150)).toBe(100)
    expect(computeRangePercent(90, 100, 150)).toBe(0)
    expect(computeRangePercent(100, 100, 100)).toBeNull()

    expect(formatArrowPct(3.84)).toBe('▲ +3.8%')
    expect(formatArrowPct(-4.21)).toBe('▼ -4.2%')
    expect(formatArrowPct(0)).toBe('0.0%')
    expect(formatCompactArrowPct(3.84)).toBe('▲3.8%')
    expect(formatCompactArrowPct(-4.21)).toBe('▼4.2%')

    expect(formatRelativeVolume(210_000_000, 100_000_000)).toBe('Vol 2.1×')
    expect(formatRelativeVolume(0, 100_000_000)).toBe('')

    expect(formatExtendedHours('AH', 151.2, 0.9)).toBe('AH $151.20 ▲0.9%')
    expect(formatExtendedHours(null, 151.2, 0.9)).toBe('')

    const nowMs = Date.parse('2026-12-04T12:00:00Z')
    expect(formatEarningsCountdown('2026-12-16', nowMs)).toBe('Earnings in 12d (Dec 16)')
    expect(formatEarningsCountdown('2026-12-04', nowMs)).toBe('Earnings today (Dec 4)')
    expect(formatEarningsCountdown('2026-11-01', nowMs)).toBe('')
  })

  it('computes portfolio asset allocation breakdown (Stocks/ETFs vs Crypto + top holding)', () => {
    const fakeRows = [
      { symbol: 'NVDA', asset_type: 'stock', shares: 100, price: 140 },
      { symbol: 'BTC-USD', asset_type: 'crypto', shares: 0.1, price: 60000 },
    ] as unknown as WatchlistItemRow[]
    const alloc = computeAllocationBreakdown(fakeRows)
    expect(alloc.has_allocation).toBe(true)
    expect(alloc.stocks_pct).toBe(70)
    expect(alloc.crypto_pct).toBe(30)
    expect(alloc.stocks_label).toBe('Stocks 70%')
    expect(alloc.crypto_label).toBe('Crypto 30%')
    expect(alloc.top_holding_pct).toBe(70)
    expect(alloc.top_holding_label).toContain('NVDA 70%')
    expect(formatCompactUsd(43100)).toBe('$43.1k')
    expect(compactSymbol('BTC-USD')).toBe('BTC')
  })

  it('parses Alternative.me Crypto Fear & Greed and optional Finnhub earnings payloads', () => {
    const fng = parseFearGreedResponse({
      data: [{ value: '62', value_classification: 'Greed' }],
    })
    expect(fng).toEqual({
      value: 62,
      classification: 'Greed',
      valueText: '62',
      direction: 'up',
    })
    expect(parseFearGreedResponse({ data: [] })).toBeNull()

    const earnings = parseFinnhubEarningsResponse(
      {
        earningsCalendar: [
          { symbol: 'NVDA', date: '2027-02-24' },
          { symbol: 'NVDA', date: '2026-12-18' },
          { symbol: 'AAPL', date: '2026-12-10' },
        ],
      },
      'nvda',
    )
    expect(earnings).toBe('2026-12-18')
    expect(parseFinnhubEarningsResponse({}, 'NVDA')).toBeNull()
  })
})

describe('Market Pulse — Yahoo Finance parsing', () => {
  it('parses equity chart response including 52W range, volume, extended hours & sparkline', () => {
    const payload = yahooChartPayload({
      symbol: 'NVDA',
      shortName: 'NVIDIA Corporation',
      price: 142.3,
      previousClose: 137.09,
      chartPreviousClose: 130.0,
      closes: [128, 131, 134, 133, 136, 138, 137.09, 142.3],
      dayLow: 138.0,
      dayHigh: 143.5,
      week52Low: 75.6,
      week52High: 152.89,
      volume: 280_000_000,
      avgVolume10d: 200_000_000,
      postMarketPrice: 143.9,
      postMarketChangePercent: 1.12,
      marketState: 'POST',
    })
    const parsed = parseYahooChartResponse(payload, 'nvda')
    expect(parsed).not.toBeNull()
    expect(parsed?.symbol).toBe('NVDA')
    expect(parsed?.name).toBe('NVIDIA Corporation')
    expect(parsed?.assetType).toBe('stock')
    expect(parsed?.price).toBe(142.3)
    expect(parsed?.prevClose).toBe(137.09)
    expect(parsed?.changePct).toBeCloseTo(((142.3 - 137.09) / 137.09) * 100, 4)
    expect(parsed?.sparkline).toHaveLength(8)
    expect(parsed?.dayLow).toBe(138.0)
    expect(parsed?.dayHigh).toBe(143.5)
    expect(parsed?.week52Low).toBe(75.6)
    expect(parsed?.week52High).toBe(152.89)
    expect(parsed?.volume).toBe(280_000_000)
    expect(parsed?.avgVolume).toBe(200_000_000)
    expect(parsed?.extLabel).toBe('AH')
    expect(parsed?.extPrice).toBe(143.9)
    expect(parsed?.extChangePct).toBeCloseTo(1.12, 2)
  })

  it('falls back to penultimate daily close when previousClose is absent', () => {
    const payload = yahooChartPayload({
      symbol: 'AAPL',
      shortName: 'Apple Inc.',
      price: 235.0,
      chartPreviousClose: 220.0,
      closes: [222.0, 226.0, 230.0, 235.0],
    })
    const parsed = parseYahooChartResponse(payload, 'AAPL')
    expect(parsed?.prevClose).toBe(230.0)
    expect(parsed?.changePct).toBeCloseTo(((235 - 230) / 230) * 100, 4)
  })

  it('detects crypto and ETF asset types accurately', () => {
    expect(inferAssetType('BTC-USD', 'CRYPTOCURRENCY')).toBe('crypto')
    expect(inferAssetType('ETH-USD')).toBe('crypto')
    expect(inferAssetType('SPY', 'ETF')).toBe('etf')
    expect(inferAssetType('NVDA', 'EQUITY')).toBe('stock')
    expect(computeChangePct(105, 100)).toBeCloseTo(5.0, 5)
    expect(computeChangePct(105, 0)).toBeNull()
  })

  it('returns null safely on Yahoo error or malformed JSON', () => {
    expect(
      parseYahooChartResponse({ chart: { result: null, error: { code: 'Not Found' } } }, 'BAD'),
    ).toBeNull()
    expect(parseYahooChartResponse(null, 'BAD')).toBeNull()
    expect(parseYahooSearchHeadline({ news: [] })).toBeNull()
  })

  it('parses up to 3 Yahoo search news headlines and enforces <=80 char shortSummary', () => {
    const longTitle =
      'NVIDIA Surges After Hyperscaler Customers Announce Record Multi-Year Blackwell AI Cluster Deployments Worldwide'
    const list = parseYahooSearchHeadlines({
      news: [
        { title: longTitle, publisher: 'Reuters', providerPublishTime: 1733258000 },
        { title: 'Cloud Capex Outlook Jumps 22%', publisher: 'Bloomberg' },
      ],
    })
    expect(list).toHaveLength(2)
    expect(list[0]?.shortSummary.length).toBeLessThanOrEqual(80)
    expect(list[0]?.publisher).toBe('Reuters')
  })
})

describe('Market Pulse — Adaptive cadence & face validation', () => {
  it('computes adaptive cadence 60s when active or alerts open, 300s when closed & quiet', () => {
    expect(computeNextRun([{ asset_type: 'stock', market_state: 'CLOSED' }], 0)).toBe('300s')
    expect(computeNextRun([{ asset_type: 'stock', market_state: 'CLOSED' }], 1)).toBe('60s')
    expect(computeNextRun([{ asset_type: 'stock', market_state: 'REGULAR' }], 0)).toBe('60s')
    expect(computeNextRun([{ asset_type: 'crypto', market_state: 'CLOSED' }], 0)).toBe('60s')
    expect(computeNextRun([], 0)).toBe('300s')
  })

  it('registers all 8 tools (add_ticker & update_thesis ui: direct), verified Android icons only, calm cards, and passes enforceFaceValidation with zero warnings', () => {
    const VERIFIED_ICONS = new Set([
      'trending_up',
      'arrow_upward',
      'arrow_downward',
      'add',
      'edit',
      'delete',
      'refresh',
      'check',
      'check_circle',
      'notifications',
      'warning',
      'info',
      'attach_money',
      'list',
      'arrow_back',
      'star',
    ])

    expect(app.tools).toHaveLength(8)
    expect(addTicker.invocation?.ui).toBe('direct')
    expect(updateThesis.invocation?.ui).toBe('direct')
    expect(app.faces).toHaveLength(6)
    expect(app.refreshTasks).toHaveLength(1)
    expect(app.refreshTasks?.[0]?.mountedOnly).toBe(false)
    expect(app.refreshTasks?.[0]?.warmup).toBe(true)
    expect(app.skill).toContain('todo')
    expect(app.skill).toContain('spend-tracker')

    // Verify dynamic icon resolver only produces verified Android icons
    for (const status of ['intact', 'watch', 'broken']) {
      for (const pct of [5.2, -3.4, 0, null]) {
        expect(VERIFIED_ICONS.has(thesisStatusIcon(status, pct))).toBe(true)
      }
    }

    const warnings: string[] = []
    for (const face of app.faces) {
      const issues = validateFaceComponents(face)
      expect(issues).toEqual([])
      enforceFaceValidation(face, `${face.id}.${face.kind ?? 'default'}`, (line) => {
        warnings.push(line)
      })

      // Audit every component for verified Android icons and calm card tones
      for (const comp of face.components) {
        const inner = comp.component
        if (!inner) continue
        const val = inner.value as Record<string, unknown>
        if (inner.case === 'card') {
          expect(val['tone']).not.toBe('warning')
        }
        const checkDynamicIcon = (raw: unknown) => {
          if (!raw || typeof raw !== 'object') return
          const rec = raw as { value?: { case?: string; value?: unknown } }
          if (rec.value?.case === 'literal' && typeof rec.value.value === 'string' && rec.value.value.length > 0) {
            expect(VERIFIED_ICONS.has(rec.value.value)).toBe(true)
          }
        }
        if (inner.case === 'chip' || inner.case === 'button') checkDynamicIcon(val['icon'])
        if (inner.case === 'listItem') checkDynamicIcon(val['leadingIcon'])
        if (inner.case === 'icon') checkDynamicIcon(val['name'])
      }
    }
    expect(warnings).toEqual([])
  })
})

describe('Market Pulse — Refresh task, macro snapshots, alert thresholds & dedup', () => {
  let sqlite: Database.Database | undefined
  let db: ReturnType<typeof createTestDb>['db']

  beforeEach(() => {
    const setup = createTestDb()
    sqlite = setup.sqlite
    db = setup.db
  })

  afterEach(() => {
    sqlite?.close()
  })

  it('triggers catalyst alert + bullets on >= threshold move, syncs macro snapshots, deduplicates within 4h', async () => {
    db.insert(watchlist_items)
      .values({
        symbol: 'NVDA',
        name: 'NVIDIA Corp',
        asset_type: 'stock',
        shares: 10,
        avg_cost: 120,
        thesis: 'AI data center leader',
        thesis_status: 'intact',
        alert_threshold_pct: 3.0,
      })
      .run()

    const mockHttp: HttpClient = {
      fetch: async (url) => {
        if (url.includes('/v8/finance/chart/NVDA')) {
          return jsonResponse(
            yahooChartPayload({
              symbol: 'NVDA',
              shortName: 'NVIDIA Corp',
              price: 145.0,
              previousClose: 138.0, // +5.07%
              closes: [130, 133, 136, 138, 145],
              week52Low: 75.6,
              week52High: 152.89,
              marketState: 'REGULAR',
            }),
          )
        }
        if (url.includes('/v8/finance/chart/SPY')) {
          return jsonResponse(
            yahooChartPayload({ symbol: 'SPY', price: 604, previousClose: 600, instrumentType: 'ETF' }),
          )
        }
        if (url.includes('/v8/finance/chart/QQQ')) {
          return jsonResponse(
            yahooChartPayload({ symbol: 'QQQ', price: 525, previousClose: 520, instrumentType: 'ETF' }),
          )
        }
        if (url.includes('alternative.me/fng')) {
          return jsonResponse({ data: [{ value: '62', value_classification: 'Greed' }] })
        }
        if (url.includes('/v1/finance/search')) {
          return jsonResponse({
            news: [
              { title: 'NVIDIA rallies on record Blackwell GPU shipments', publisher: 'Bloomberg' },
              { title: 'Cloud capex surges across hyperscalers', publisher: 'Reuters' },
            ],
          })
        }
        return new Response('Not found', { status: 404 })
      },
    }

    const t0 = Date.parse('2026-12-03T15:00:00Z')
    const r1 = await runRefreshQuotes({ db, http: mockHttp, nowMs: t0 })
    expect(r1.refreshed).toBe(1)
    expect(r1.failed).toBe(0)
    expect(r1.alerts_triggered).toBe(1)
    expect(r1.macro_updated).toBe(3)
    expect(r1.nextRun).toBe('60s')

    const macroRows = db.select().from(macro_snapshots).all()
    expect(macroRows).toHaveLength(3)

    const alertsAfter1 = db.select().from(catalyst_alerts).all()
    expect(alertsAfter1).toHaveLength(1)
    expect(alertsAfter1[0]?.headline).toContain('Blackwell GPU shipments')

    const nvda = db.select().from(watchlist_items).all()[0]
    expect(nvda?.catalyst_summary).toBe('NVIDIA rallies on record Blackwell GPU shipments')
    expect(nvda?.thesis_status).toBe('watch')
    expect(nvda?.sparkline).toBeTruthy()
    expect(nvda?.catalyst_bullets_json).toContain('Cloud capex surges')

    // 1 hour later: should NOT create a duplicate alert
    const r2 = await runRefreshQuotes({ db, http: mockHttp, nowMs: t0 + 60 * 60 * 1000 })
    expect(r2.alerts_triggered).toBe(0)
    expect(db.select().from(catalyst_alerts).all()).toHaveLength(1)

    // 4h + 1m later: should allow a new alert
    const r3 = await runRefreshQuotes({
      db,
      http: mockHttp,
      nowMs: t0 + ALERT_DEDUP_WINDOW_MS + 60_000,
    })
    expect(r3.alerts_triggered).toBe(1)
    expect(db.select().from(catalyst_alerts).all()).toHaveLength(2)
  })

  it('preserves cached quotes when HTTP fails and degrades gracefully when news search fails', async () => {
    db.insert(watchlist_items)
      .values({
        symbol: 'AAPL',
        name: 'Apple Inc',
        asset_type: 'stock',
        alert_threshold_pct: 2.0,
        price: 230.0,
        prev_close: 228.0,
        change_pct: 0.88,
      })
      .run()

    const failingHttp: HttpClient = {
      fetch: async () => {
        throw new Error('Network offline')
      },
    }

    const offlineRes = await runRefreshQuotes({ db, http: failingHttp })
    expect(offlineRes.refreshed).toBe(0)
    expect(offlineRes.failed).toBe(1)
    const cached = db.select().from(watchlist_items).all()[0]
    expect(cached?.price).toBe(230.0)

    const newsLimitedHttp: HttpClient = {
      fetch: async (url) => {
        if (url.includes('/v8/finance/chart/AAPL')) {
          return jsonResponse(
            yahooChartPayload({
              symbol: 'AAPL',
              price: 240.0,
              previousClose: 230.0,
              marketState: 'CLOSED',
            }),
          )
        }
        return new Response('Too Many Requests', { status: 429 })
      },
    }

    const partialRes = await runRefreshQuotes({ db, http: newsLimitedHttp })
    expect(partialRes.refreshed).toBe(1)
    expect(partialRes.alerts_triggered).toBe(1)
    const alert = db.select().from(catalyst_alerts).all()[0]
    expect(alert?.headline).toContain('AAPL moved +4.3%')
  })
})

describe('Market Pulse — Tools & synchronous resolvers', () => {
  let sqlite: Database.Database | undefined
  let db: ReturnType<typeof createTestDb>['db']

  beforeEach(() => {
    const setup = createTestDb()
    sqlite = setup.sqlite
    db = setup.db
  })

  afterEach(() => {
    sqlite?.close()
  })

  it('runs full tool lifecycle: add, update_thesis (with bullets), list_watchlist, ack, remove, seed', async () => {
    const mockHttp: HttpClient = {
      fetch: async (url) => {
        if (url.includes('NVDA')) {
          return jsonResponse(
            yahooChartPayload({
              symbol: 'NVDA',
              shortName: 'NVIDIA Corp',
              price: 150.0,
              previousClose: 140.0,
              week52Low: 75,
              week52High: 155,
              marketState: 'REGULAR',
            }),
          )
        }
        return jsonResponse({ news: [] })
      },
    }

    const ctx = makeToolCtx(db, mockHttp)

    const added = await addTicker.execute(ctx, {
      symbol: 'nvda',
      shares: 10,
      avg_cost: 120,
      thesis: 'AI GPU dominance',
      alert_threshold_pct: 3.0,
    })
    expect(added.error).toBeUndefined()
    const addRes = added.result as { action: string; quote_fetched: boolean; item: { symbol: string; price: number } }
    expect(addRes.action).toBe('added')
    expect(addRes.quote_fetched).toBe(true)
    expect(addRes.item.symbol).toBe('NVDA')
    expect(addRes.item.price).toBe(150)

    const missingPrompt = await updateThesis.execute(ctx, { symbol: 'NVDA' })
    expect(missingPrompt.result).toBeNull()
    expect(missingPrompt.missing?.fields).toEqual(['thesis', 'thesis_status'])

    const updated = await updateThesis.execute(ctx, {
      symbol: 'NVDA',
      thesis_status: 'watch',
      catalyst_summary: 'Export rule chatter offsets strong Blackwell orders',
      catalyst_bullets: ['Blackwell rack shipments beat guidance', 'Export policy review underway'],
      next_earnings_date: '2027-02-24',
    })
    expect(updated.error).toBeUndefined()

    const noHttpRes = await refreshQuotesTool.execute(makeToolCtx(db), {})
    expect(noHttpRes.result).toBeNull()
    expect(noHttpRes.error).toContain('http capability')

    const refRes = await refreshQuotesTool.execute(ctx, {})
    expect(refRes.error).toBeUndefined()
    expect((refRes.result as { alerts_triggered: number }).alerts_triggered).toBe(1)

    const listed = await listWatchlist.execute(ctx, {})
    const listData = listed.result as {
      portfolio: { total_value: number; day_pnl: number; total_pnl: number }
      allocation: { stocks_pct: number }
      open_alerts_count: number
      alerts: Array<{ id: string }>
    }
    expect(listData.portfolio.total_value).toBeCloseTo(1500, 2)
    expect(listData.portfolio.day_pnl).toBeCloseTo(100, 2)
    expect(listData.portfolio.total_pnl).toBeCloseTo(300, 2)
    expect(listData.allocation.stocks_pct).toBe(100)
    expect(listData.open_alerts_count).toBe(1)

    const alertId = listData.alerts[0]!.id
    expect((await ackAlert.execute(ctx, { id: alertId })).error).toBeUndefined()
    expect((await ackAllAlerts.execute(ctx, {})).error).toBeUndefined()
    expect((await removeTicker.execute(ctx, { symbol: 'NVDA' })).error).toBeUndefined()

    const seeded = await seedStarterWatchlist.execute(makeToolCtx(db), {})
    expect(seeded.error).toBeUndefined()
    expect((seeded.result as { seeded_symbols: string[] }).seeded_symbols).toEqual([
      'NVDA',
      'AAPL',
      'MSFT',
      'BTC-USD',
    ])
  })

  it('resolves all 3 faces synchronously with v0.3 macro, asset_filter, sparklines, ranges & bullets', async () => {
    const emptyPulse = resolvePulse({ db, params: {} })
    expect(emptyPulse).not.toBeInstanceOf(Promise)
    expect(emptyPulse['is_empty']).toBe(true)

    await seedStarterWatchlist.execute(makeToolCtx(db), {})
    db.insert(catalyst_alerts)
      .values({
        symbol: 'NVDA',
        change_pct: 3.8,
        price: 142.3,
        headline: 'Blackwell shipments beat Street estimates',
        thesis_impact: 'intact',
        acknowledged: 0,
        triggered_at: new Date().toISOString(),
      })
      .run()

    const pulseAll = resolvePulse({ db, params: {} })
    expect(pulseAll['is_empty']).toBe(false)
    expect((pulseAll['compact_items'] as unknown[]).length).toBe(3)
    expect((pulseAll['macro'] as { has: boolean; line: string }).has).toBe(true)
    expect((pulseAll['macro'] as { line: string }).line).toContain('SPY')
    expect((pulseAll['allocation'] as { has_allocation: boolean }).has_allocation).toBe(true)
    expect((pulseAll['alert'] as { top_compact: string }).top_compact.length).toBeLessThanOrEqual(42)
    expect((pulseAll['items'] as Array<{ expanded_trailing: string }>)[0]?.expanded_trailing).toContain('$')

    const pulseCrypto = resolvePulse({ db, params: { asset_filter: 'crypto' } })
    expect((pulseCrypto['items'] as Array<{ symbol: string }>).map((i) => i.symbol)).toEqual(['BTC-USD'])

    const tickerNvda = resolveTicker({ db, params: { symbol: 'nvda' } })
    expect(tickerNvda['has_sparkline']).toBe(true)
    expect(tickerNvda['has_day_range']).toBe(true)
    expect(tickerNvda['has_week52']).toBe(true)
    expect(tickerNvda['has_bullets']).toBe(true)
    expect((tickerNvda['catalyst_bullets'] as unknown[]).length).toBeLessThanOrEqual(2)
    expect(String(tickerNvda['position_value_label'])).toMatch(/^Value \$/)
    expect(tickerNvda['change_sublabel']).not.toBe('—')

    const alertsData = resolveAlerts({ db, params: {} })
    expect(alertsData['open_count']).toBe(1)
    expect(String((alertsData['items'] as Array<{ trailing_pct: string }>)[0]?.trailing_pct)).toContain('▲')
  })
})
