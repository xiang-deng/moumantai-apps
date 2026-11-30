import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { runRefreshGames } from '../refresh-tasks/refresh-games.ts'
import { LEAGUES, type LeagueKey } from '../context.ts'

/** Manual trigger — shares body with `refresh_games` (same upserts, same budget). */
export default defineTool({
  name: 'refresh_scoreboard',
  description: 'Manually refresh scoreboard data from upstream (the current date window). Counts against the per-app upstream budget.',
  input: z.object({
    league: z.enum(LEAGUES as [LeagueKey, ...LeagueKey[]]).optional()
      .describe('Optional: refresh only this league. Default: all leagues.'),
  }),
  execute: async (ctx, args) => {
    // `http` and `cacheAsset` are facades the framework only hands to an app
    // whose `http` / `assets` capabilities were GRANTED, so an ungranted
    // install fails here rather than at the socket.
    if (!ctx.http || !ctx.cacheAsset) {
      return { result: null, error: 'http/assets capability not granted for this app.' }
    }
    try {
      const result = await runRefreshGames({
        db: ctx.db,
        http: ctx.http,
        cacheAsset: ctx.cacheAsset,
        leagues: args.league ? [args.league] : LEAGUES,
      })
      return { result: { ok: true, ...result } }
    } catch (err) {
      return { result: null, error: err instanceof Error ? err.message : String(err) }
    }
  },
})
