import { defineTool } from 'moumantai'
import { runRefreshGames } from '../refresh-tasks/refresh-games.js'
import { LEAGUES } from '../context.js'

/** Manual trigger — shares body with `refresh_games` (same upserts, same budget). */
export default defineTool({
  name: 'refresh_scoreboard',
  description: 'Manually refresh scoreboard data from upstream (the current date window). Counts against the per-app upstream budget.',
  parameters: {
    league: { type: 'string', description: 'Optional: refresh only this league. Default: all leagues.' },
  },
  execute: async ({ params, db, http, cacheAsset }) => {
    if (!http || !cacheAsset) {
      return { result: null, error: 'http/cacheAsset not available; framework wiring incomplete.' }
    }
    const league = typeof params.league === 'string' ? params.league.toLowerCase() : null
    if (league && !(LEAGUES as readonly string[]).includes(league)) {
      return { result: null, error: `Unknown league "${league}". Use one of: ${LEAGUES.join(', ')}.` }
    }
    try {
      const result = await runRefreshGames({
        db,
        http,
        cacheAsset,
        leagues: league ? [league as typeof LEAGUES[number]] : (LEAGUES as unknown as typeof LEAGUES[number][]),
      })
      return { result: { ok: true, ...result } }
    } catch (err) {
      return { result: null, error: err instanceof Error ? err.message : String(err) }
    }
  },
})
