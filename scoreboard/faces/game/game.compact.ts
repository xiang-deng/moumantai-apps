/**
 * Game face — compact variant (watch / IoT / narrow web).
 *
 * Glance hero: away score / status pill / home score, centered. No logos,
 * records, last-play, or stats (those are on the expanded variant).
 * Face-bound refresh worker is deduped per (faceId, params) across clients.
 * Cadence: 5s when live, 30s otherwise.
 */

import { defineFace } from '@moumantai/app'
import { scaffold, column, hero } from '@moumantai/app/ui'
import { BodyKind } from '@moumantai/protocol/generated/moumantai/v1'
import { eq } from 'drizzle-orm'
import { resolve } from './game.resolve.ts'
import { gameCompactHero } from './game.parts.ts'
import { runRefreshGameDetail } from '../../lib/refresh-game-detail.ts'
import { appRefreshContext } from '../../lib/refresh-ctx.ts'
import { LEAGUES, type ScoreboardContext } from '../../context.ts'
import { LEAGUE_KEYS_PROMPT } from '../../leagues.ts'
import { cache_games } from '../../schema.ts'

const LEAGUE_SET = new Set<string>(LEAGUES)

function asLeague(v: unknown, fallback: ScoreboardContext['default_league']): ScoreboardContext['default_league'] {
  if (typeof v === 'string' && LEAGUE_SET.has(v)) return v as ScoreboardContext['default_league']
  return fallback
}

const { root: heroRoot, children: heroChildren } = gameCompactHero()

export default defineFace({
  id: 'game',
  label: 'Game',
  position: 1,
  kind: 'compact',
  params: {
    game_id: {
      type: 'string',
      description: 'ESPN game id (passed by the scoreboard list when a card is tapped).',
    },
    league: {
      type: 'string',
      description: `League: ${LEAGUE_KEYS_PROMPT}. Falls back to context.default_league when unset.`,
    },
  },
  viewToolDescription:
    'Open the detail view for a specific game. Pass `game_id` and `league` together (the scoreboard list does this automatically when a game card is tapped).',
  resolve,
  refresh: {
    every: '30s',
    run: async (raw) => {
      const ctx = appRefreshContext(raw)
      if (!ctx.http) return {}
      const params = (ctx.params ?? {}) as { game_id?: string; league?: string }
      const gameId = params.game_id
      if (!gameId) return {}
      const league = asLeague(
        params.league,
        ((ctx.context ?? {}) as Partial<ScoreboardContext>).default_league ?? 'nhl',
      )
      let fingerprint: string | undefined
      try {
        const r = await runRefreshGameDetail({
          db: ctx.db,
          http: ctx.http,
          cacheAsset: ctx.cacheAsset,
          league,
          gameId,
        })
        fingerprint = r.fingerprint
      } catch {
        return {}
      }
      const row = ctx.db
        .select({ status: cache_games.status })
        .from(cache_games)
        .where(eq(cache_games.id, gameId))
        .get()
      const next = row?.status === 'live' ? { nextRun: '5s' } : {}
      return fingerprint ? { ...next, fingerprint } : next
    },
  },
  components: [
    scaffold('root', { body: 'content', body_kind: BodyKind.CANVAS }),
    column('content', ['hero_box'], { horizontal_alignment: 'center' }),
    ...hero('hero_box', heroRoot),
    ...heroChildren,
  ],
})
