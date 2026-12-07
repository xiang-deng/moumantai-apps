import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { runRefreshQuotes } from '../refresh-tasks/refresh-quotes.ts'
import { normalizeSymbol } from '../lib/format.ts'

export default defineTool({
  name: 'refresh_quotes',
  description:
    'Manually refresh live market quotes from Yahoo Finance for all watched tickers (or a single symbol) and check move alert thresholds.',
  input: z.object({
    symbol: z
      .string()
      .trim()
      .min(1)
      .optional()
      .describe('Optional single ticker symbol to refresh; omit to refresh the full watchlist'),
  }),
  invocation: { model: true, ui: 'direct' },
  timeoutMs: 30_000,
  execute: async (ctx, args) => {
    if (!ctx.http) {
      return {
        result: null,
        error: 'http capability is not granted for Market Pulse. Approve the app to fetch live quotes.',
      }
    }

    const symbols = args.symbol ? [normalizeSymbol(args.symbol)] : undefined
    const summary = await runRefreshQuotes({
      db: ctx.db,
      http: ctx.http,
      signal: ctx.signal,
      ...(symbols ? { symbols } : {}),
    })

    return {
      result: {
        ok: true,
        refreshed: summary.refreshed,
        failed: summary.failed,
        alerts_triggered: summary.alerts_triggered,
        next_run: summary.nextRun,
        per_symbol: summary.per_symbol,
      },
    }
  },
})
