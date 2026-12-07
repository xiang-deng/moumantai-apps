import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { defineTool } from '@moumantai/app'
import { macro_snapshots, watchlist_items, type AssetType, type ThesisStatus } from '../schema.ts'
import { runRefreshQuotes, upsertMacroSnapshots } from '../refresh-tasks/refresh-quotes.ts'
import type { ParsedMacroSnapshot } from '../sources/macro.ts'

interface StarterSeed {
  symbol: string
  name: string
  asset_type: AssetType
  shares: number
  avg_cost: number
  thesis: string
  thesis_status: ThesisStatus
  alert_threshold_pct: number
  fallback_price: number
  fallback_prev_close: number
  fallback_catalyst: string
  fallback_bullets: string[]
  fallback_sparkline: string
  fallback_day_low: number
  fallback_day_high: number
  fallback_week52_low: number
  fallback_week52_high: number
  fallback_volume: number
  fallback_avg_volume: number
}

export const STARTER_WATCHLIST: readonly StarterSeed[] = [
  {
    symbol: 'NVDA',
    name: 'NVIDIA Corp',
    asset_type: 'stock',
    shares: 50,
    avg_cost: 118.0,
    thesis:
      'Dominant AI accelerator & CUDA ecosystem; data center capex cycle drives multi-year GPU/networking growth.',
    thesis_status: 'intact',
    alert_threshold_pct: 3.0,
    fallback_price: 142.3,
    fallback_prev_close: 137.09,
    fallback_catalyst: 'Hyperscaler Blackwell ramp & strong AI DC demand',
    fallback_bullets: [
      'Hyperscaler AI data center capex guides higher into next fiscal year',
      'Blackwell rack-scale shipments accelerating across cloud tier-1s',
      'Gross margins holding mid-70s despite next-gen ramp costs',
    ],
    fallback_sparkline: '▁▂▃▄▅▆▇█',
    fallback_day_low: 138.4,
    fallback_day_high: 143.6,
    fallback_week52_low: 75.6,
    fallback_week52_high: 152.89,
    fallback_volume: 285_000_000,
    fallback_avg_volume: 210_000_000,
  },
  {
    symbol: 'AAPL',
    name: 'Apple Inc',
    asset_type: 'stock',
    shares: 40,
    avg_cost: 212.5,
    thesis:
      'High-margin Services recurring revenue + installed base upgrade cycle powered by on-device AI.',
    thesis_status: 'intact',
    alert_threshold_pct: 2.5,
    fallback_price: 234.8,
    fallback_prev_close: 232.15,
    fallback_catalyst: 'Services margin expansion offsets hardware seasonality',
    fallback_bullets: [
      'Services revenue continues double-digit YoY growth at 70%+ gross margin',
      'On-device Apple Intelligence rollout supports flagship iPhone mix',
      'Steady $90B+ annual buyback cadence underpins EPS growth',
    ],
    fallback_sparkline: '▂▃▃▄▅▅▆▇',
    fallback_day_low: 231.9,
    fallback_day_high: 235.4,
    fallback_week52_low: 164.08,
    fallback_week52_high: 242.75,
    fallback_volume: 46_000_000,
    fallback_avg_volume: 42_000_000,
  },
  {
    symbol: 'MSFT',
    name: 'Microsoft Corp',
    asset_type: 'stock',
    shares: 25,
    avg_cost: 410.0,
    thesis:
      'Azure AI cloud acceleration + enterprise Copilot seat monetization with durable operating margins.',
    thesis_status: 'intact',
    alert_threshold_pct: 2.5,
    fallback_price: 438.5,
    fallback_prev_close: 434.2,
    fallback_catalyst: 'Azure AI workloads & enterprise Copilot adoption steady',
    fallback_bullets: [
      'Azure AI services contribution expands each quarter on inference demand',
      'Microsoft 365 Copilot enterprise seat expansions remain resilient',
      'Cloud capex investment backed by multi-year enterprise backlog',
    ],
    fallback_sparkline: '▃▃▄▅▄▆▆▇',
    fallback_day_low: 433.8,
    fallback_day_high: 440.1,
    fallback_week52_low: 366.5,
    fallback_week52_high: 468.35,
    fallback_volume: 21_500_000,
    fallback_avg_volume: 19_800_000,
  },
  {
    symbol: 'BTC-USD',
    name: 'Bitcoin USD',
    asset_type: 'crypto',
    shares: 0.25,
    avg_cost: 76000.0,
    thesis:
      'Scarce digital store of value supported by spot ETF inflows and institutional treasury adoption.',
    thesis_status: 'intact',
    alert_threshold_pct: 4.0,
    fallback_price: 96400.0,
    fallback_prev_close: 93850.0,
    fallback_catalyst: 'Spot ETF inflows & macro liquidity support momentum',
    fallback_bullets: [
      'US spot Bitcoin ETFs post sustained net weekly institutional inflows',
      'Post-halving issuance supply squeeze tightens exchange liquidity',
      'Macro rate-cut trajectory supports risk-asset liquidity tailwinds',
    ],
    fallback_sparkline: '▂▃▅▄▆▇▆█',
    fallback_day_low: 93_400,
    fallback_day_high: 97_200,
    fallback_week52_low: 49_120,
    fallback_week52_high: 103_900,
    fallback_volume: 42_000_000_000,
    fallback_avg_volume: 34_000_000_000,
  },
]

export const STARTER_MACRO_FALLBACK: readonly ParsedMacroSnapshot[] = [
  { key: 'SPY', label: 'SPY', value_text: '▲0.4%', change_pct: 0.4, direction: 'up' },
  { key: 'QQQ', label: 'QQQ', value_text: '▲0.8%', change_pct: 0.8, direction: 'up' },
  { key: 'FNG', label: 'F&G', value_text: '62', change_pct: 62, direction: 'up' },
]

export default defineTool({
  name: 'seed_starter_watchlist',
  description:
    'Populate a demo-ready starter watchlist (NVDA, AAPL, MSFT, BTC-USD) with sample investment theses, sparklines, ranges, and macro context, then trigger an immediate live quote fetch (falling back cleanly to seed data if offline).',
  input: z.object({}),
  invocation: { model: true, ui: 'direct' },
  timeoutMs: 25_000,
  execute: async (ctx) => {
    const nowIso = new Date().toISOString()
    const insertedSymbols: string[] = []
    const existingSymbols: string[] = []

    for (const seed of STARTER_WATCHLIST) {
      const existing = ctx.db
        .select({ id: watchlist_items.id })
        .from(watchlist_items)
        .where(eq(watchlist_items.symbol, seed.symbol))
        .get()

      if (existing) {
        existingSymbols.push(seed.symbol)
        continue
      }

      const fallbackChangePct =
        ((seed.fallback_price - seed.fallback_prev_close) / seed.fallback_prev_close) * 100

      ctx.db
        .insert(watchlist_items)
        .values({
          symbol: seed.symbol,
          name: seed.name,
          asset_type: seed.asset_type,
          shares: seed.shares,
          avg_cost: seed.avg_cost,
          thesis: seed.thesis,
          thesis_status: seed.thesis_status,
          alert_threshold_pct: seed.alert_threshold_pct,
          price: seed.fallback_price,
          prev_close: seed.fallback_prev_close,
          change_pct: fallbackChangePct,
          market_state: seed.asset_type === 'crypto' ? 'REGULAR' : 'CLOSED',
          catalyst_summary: seed.fallback_catalyst,
          catalyst_bullets_json: JSON.stringify(seed.fallback_bullets),
          sparkline: seed.fallback_sparkline,
          day_low: seed.fallback_day_low,
          day_high: seed.fallback_day_high,
          week52_low: seed.fallback_week52_low,
          week52_high: seed.fallback_week52_high,
          volume: seed.fallback_volume,
          avg_volume: seed.fallback_avg_volume,
          quote_updated_at: nowIso,
        })
        .run()

      insertedSymbols.push(seed.symbol)
    }

    // Seed offline fallback macro snapshots if none exist yet
    const existingMacro = ctx.db.select({ key: macro_snapshots.key }).from(macro_snapshots).all()
    if (existingMacro.length === 0) {
      upsertMacroSnapshots(ctx.db, STARTER_MACRO_FALLBACK, nowIso)
    }

    let liveRefreshed = 0
    let failed = 0
    let alertsTriggered = 0
    let macroUpdated = 0

    if (ctx.http) {
      const refreshResult = await runRefreshQuotes({
        db: ctx.db,
        http: ctx.http,
        signal: ctx.signal,
      })
      liveRefreshed = refreshResult.refreshed
      failed = refreshResult.failed
      alertsTriggered = refreshResult.alerts_triggered
      macroUpdated = refreshResult.macro_updated
    }

    return {
      result: {
        seeded_symbols: insertedSymbols,
        already_present: existingSymbols,
        live_refreshed: liveRefreshed,
        failed,
        alerts_triggered: alertsTriggered,
        macro_updated: macroUpdated,
      },
    }
  },
})
