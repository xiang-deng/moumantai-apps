/**
 * `runRefreshGameDetail` — shared refresh body for the game face and the
 * `refresh_game_detail` tool.
 *
 * Fetches ESPN's summary endpoint (game + teams + boxscore + plays) and
 * upserts all three cache tables. Direct navigation to the game face works
 * without scoreboard open because this call populates everything the resolver
 * needs.
 */

import { inArray } from 'drizzle-orm'
import type { HttpClient } from '@moumantai/app'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { createHash } from 'node:crypto'
import { fetchGameDetail, type League } from '../sources/espn.ts'
import { cache_games, cache_teams, cache_game_detail } from '../schema.ts'
import { buildConflictUpdateColumns } from './drizzle-helpers.ts'
import type { CacheAsset } from './refresh-ctx.ts'

export interface RunRefreshGameDetailOptions {
  db: BetterSQLite3Database
  http: HttpClient
  cacheAsset?: CacheAsset
  league: League
  gameId: string
  nowMs?: number
}

export interface RunRefreshGameDetailResult {
  /** Stable hash of game + detail rendering-relevant fields. Empty string
   *  when the upstream returned nothing. Caller (face refresh) compares
   *  against the prior tick to decide whether to broadcast. */
  fingerprint: string
}

export async function runRefreshGameDetail(opts: RunRefreshGameDetailOptions): Promise<RunRefreshGameDetailResult> {
  const fetchedAt = Math.floor((opts.nowMs ?? Date.now()) / 1000)
  const payload = await fetchGameDetail(opts.http, opts.league, opts.gameId)

  // Teams first — cache_games has an FK on home/away_team_id.
  if (payload.teams.length > 0) {
    const existing = opts.db.select({ id: cache_teams.id, logo_url: cache_teams.logo_url })
      .from(cache_teams)
      .where(inArray(cache_teams.id, payload.teams.map((t) => t.id)))
      .all()
    const existingLogos = new Map(existing.map((r) => [r.id, r.logo_url]))

    const teamRows: Array<typeof cache_teams.$inferInsert> = []
    for (const t of payload.teams) {
      let logo_url: string | null = null
      const cached = existingLogos.get(t.id)
      if (cached && cached.startsWith('/apps/scoreboard/assets/')) {
        logo_url = cached
      } else if (t.remote_logo_url && opts.cacheAsset) {
        try { logo_url = await opts.cacheAsset(t.remote_logo_url) } catch { logo_url = null }
      }
      teamRows.push({
        id: t.id,
        league: t.league,
        name: t.name,
        abbreviation: t.abbreviation,
        short_name: t.short_name,
        logo_url,
        primary_color: t.primary_color,
        secondary_color: t.secondary_color,
        record: t.record,
        fetched_at: fetchedAt,
      })
    }

    opts.db.insert(cache_teams)
      .values(teamRows)
      .onConflictDoUpdate({
        target: cache_teams.id,
        set: buildConflictUpdateColumns(cache_teams, [
          'name', 'abbreviation', 'short_name', 'logo_url',
          'primary_color', 'secondary_color', 'record', 'fetched_at',
        ]),
      })
      .run()
  }

  if (payload.game) {
    const g = payload.game
    opts.db.insert(cache_games)
      .values({
        id: g.id, league: g.league, date: g.date, status: g.status,
        period: g.period, clock: g.clock,
        home_team_id: g.home_team_id, away_team_id: g.away_team_id,
        home_score: g.home_score, away_score: g.away_score,
        start_time: g.start_time, venue: g.venue, round: g.round,
        fetched_at: fetchedAt,
      })
      .onConflictDoUpdate({
        target: cache_games.id,
        set: buildConflictUpdateColumns(cache_games, [
          'status', 'period', 'clock', 'home_score', 'away_score', 'round', 'fetched_at',
        ]),
      })
      .run()
  }

  if (payload.detail) {
    const d = payload.detail
    opts.db.insert(cache_game_detail)
      .values({
        game_id: d.game_id,
        status_detail: d.status_detail,
        last_play: d.last_play,
        team_stats_json: d.team_stats_json,
        fetched_at: fetchedAt,
      })
      .onConflictDoUpdate({
        target: cache_game_detail.game_id,
        set: buildConflictUpdateColumns(cache_game_detail, [
          'status_detail', 'last_play', 'team_stats_json', 'fetched_at',
        ]),
      })
      .run()
  }

  // Fingerprint covers rendering-relevant fields (excludes fetched_at and
  // immutable team metadata). The framework skips the post-task broadcast
  // when two consecutive ticks produce the same hash.
  const fp = {
    g: payload.game ? [
      payload.game.id, payload.game.status, payload.game.period, payload.game.clock,
      payload.game.home_score, payload.game.away_score, payload.game.start_time, payload.game.venue,
    ] : null,
    d: payload.detail ? [
      payload.detail.status_detail, payload.detail.last_play, payload.detail.team_stats_json,
    ] : null,
  }
  const fingerprint = createHash('sha1').update(JSON.stringify(fp)).digest('hex')
  return { fingerprint }
}
