import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { defineTool } from '@moumantai/app'
import { watchlist_items } from '../schema.ts'
import { normalizeSymbol, truncateCatalyst } from '../lib/format.ts'
import { fetchYahooQuote, inferAssetType } from '../sources/yahoo.ts'

export default defineTool({
  name: 'add_ticker',
  description:
    'Add or update a stock, ETF, or crypto ticker on the watchlist with optional position size, average cost basis, personal investment thesis, catalyst bullets, earnings date, and custom % move alert threshold. Immediately fetches a live Yahoo Finance quote (with sparkline, 52W range, volume & extended hours) when http access is granted.',
  input: z.object({
    symbol: z
      .string()
      .trim()
      .min(1)
      .describe('Ticker symbol (e.g. NVDA, AAPL, SPY, BTC-USD, ETH-USD)'),
    name: z
      .string()
      .trim()
      .min(1)
      .optional()
      .describe('Optional display name; auto-filled from Yahoo Finance if omitted'),
    asset_type: z
      .enum(['stock', 'etf', 'crypto'])
      .optional()
      .describe("Asset category: 'stock', 'etf', or 'crypto' (auto-detected if omitted)"),
    shares: z
      .number()
      .min(0)
      .optional()
      .describe('Optional number of shares or coins held for P&L calculation'),
    avg_cost: z
      .number()
      .min(0)
      .optional()
      .describe('Optional average cost basis per unit in USD'),
    thesis: z
      .string()
      .trim()
      .optional()
      .describe('Personal investment thesis explaining why you own or watch this asset'),
    thesis_status: z
      .enum(['intact', 'watch', 'broken'])
      .optional()
      .describe("Thesis health: 'intact' (default), 'watch', or 'broken'"),
    alert_threshold_pct: z
      .number()
      .positive()
      .optional()
      .describe('Trigger catalyst alert when |day change %| >= this threshold (default 3.0)'),
    catalyst_summary: z
      .string()
      .trim()
      .optional()
      .describe('Optional concise <=80 char 1-line catalyst summary for Glasses HUD'),
    catalyst_bullets: z
      .array(z.string().trim().min(1))
      .max(3)
      .optional()
      .describe('Optional up to 3 concise catalyst bullet points for ticker detail'),
    next_earnings_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .describe("Optional next earnings date in ISO 'YYYY-MM-DD' format"),
  }),
  invocation: { model: true, ui: 'direct' },
  timeoutMs: 15_000,
  execute: async (ctx, args) => {
    const symbol = normalizeSymbol(args.symbol)
    if (!symbol) {
      return { result: null, error: 'Ticker symbol cannot be empty.' }
    }

    const existing = ctx.db
      .select()
      .from(watchlist_items)
      .where(eq(watchlist_items.symbol, symbol))
      .get()

    let quoteFetched = false
    let quoteError: string | undefined
    let fetchedQuote: Awaited<ReturnType<typeof fetchYahooQuote>>['quote'] = null
    let fetchedAtIso: string | undefined

    if (ctx.http) {
      const res = await fetchYahooQuote(ctx.http, symbol, ctx.signal)
      if (res.quote) {
        quoteFetched = true
        fetchedQuote = res.quote
        fetchedAtIso = new Date().toISOString()
      } else if (res.error) {
        quoteError = res.error
      }
    }

    const catalyst =
      args.catalyst_summary !== undefined
        ? args.catalyst_summary.length > 0
          ? truncateCatalyst(args.catalyst_summary)
          : null
        : undefined

    const bulletsJson =
      args.catalyst_bullets !== undefined
        ? JSON.stringify(args.catalyst_bullets.slice(0, 3).map((b) => truncateCatalyst(b, 110)))
        : undefined

    if (existing) {
      const updated = ctx.db
        .update(watchlist_items)
        .set({
          name:
            args.name ??
            (existing.name === symbol && fetchedQuote?.name ? fetchedQuote.name : existing.name),
          asset_type: args.asset_type ?? existing.asset_type,
          shares: args.shares ?? existing.shares,
          avg_cost: args.avg_cost ?? existing.avg_cost,
          thesis: args.thesis ?? existing.thesis,
          thesis_status: args.thesis_status ?? existing.thesis_status,
          alert_threshold_pct: args.alert_threshold_pct ?? existing.alert_threshold_pct,
          catalyst_summary: catalyst !== undefined ? catalyst : existing.catalyst_summary,
          catalyst_bullets_json: bulletsJson !== undefined ? bulletsJson : existing.catalyst_bullets_json,
          next_earnings_date: args.next_earnings_date ?? existing.next_earnings_date,
          ...(quoteFetched && fetchedQuote
            ? {
                price: fetchedQuote.price,
                prev_close: fetchedQuote.prevClose ?? existing.prev_close,
                change_pct: fetchedQuote.changePct ?? existing.change_pct,
                market_state: fetchedQuote.marketState ?? existing.market_state,
                sparkline: fetchedQuote.sparkline ?? existing.sparkline,
                day_low: fetchedQuote.dayLow ?? existing.day_low,
                day_high: fetchedQuote.dayHigh ?? existing.day_high,
                week52_low: fetchedQuote.week52Low ?? existing.week52_low,
                week52_high: fetchedQuote.week52High ?? existing.week52_high,
                volume: fetchedQuote.volume ?? existing.volume,
                avg_volume: fetchedQuote.avgVolume ?? existing.avg_volume,
                ext_price: fetchedQuote.extPrice,
                ext_change_pct: fetchedQuote.extChangePct,
                ext_label: fetchedQuote.extLabel,
                quote_updated_at: fetchedAtIso ?? existing.quote_updated_at,
              }
            : {}),
        })
        .where(eq(watchlist_items.id, existing.id))
        .returning()
        .get()

      return {
        result: {
          action: 'updated',
          item: updated,
          quote_fetched: quoteFetched,
          ...(quoteError ? { quote_warning: quoteError } : {}),
        },
      }
    }

    const inserted = ctx.db
      .insert(watchlist_items)
      .values({
        symbol,
        name: args.name ?? fetchedQuote?.name ?? symbol,
        asset_type: args.asset_type ?? fetchedQuote?.assetType ?? inferAssetType(symbol),
        shares: args.shares ?? 0,
        avg_cost: args.avg_cost ?? 0,
        thesis: args.thesis ?? '',
        thesis_status: args.thesis_status ?? 'intact',
        alert_threshold_pct: args.alert_threshold_pct ?? 3.0,
        price: fetchedQuote?.price ?? null,
        prev_close: fetchedQuote?.prevClose ?? null,
        change_pct: fetchedQuote?.changePct ?? null,
        market_state: fetchedQuote?.marketState ?? null,
        catalyst_summary: catalyst ?? null,
        catalyst_bullets_json: bulletsJson ?? null,
        next_earnings_date: args.next_earnings_date ?? null,
        sparkline: fetchedQuote?.sparkline ?? null,
        day_low: fetchedQuote?.dayLow ?? null,
        day_high: fetchedQuote?.dayHigh ?? null,
        week52_low: fetchedQuote?.week52Low ?? null,
        week52_high: fetchedQuote?.week52High ?? null,
        volume: fetchedQuote?.volume ?? null,
        avg_volume: fetchedQuote?.avgVolume ?? null,
        ext_price: fetchedQuote?.extPrice ?? null,
        ext_change_pct: fetchedQuote?.extChangePct ?? null,
        ext_label: fetchedQuote?.extLabel ?? null,
        quote_updated_at: fetchedAtIso ?? null,
      })
      .returning()
      .get()

    return {
      result: {
        action: 'added',
        item: inserted,
        quote_fetched: quoteFetched,
        ...(quoteError ? { quote_warning: quoteError } : {}),
      },
    }
  },
})
