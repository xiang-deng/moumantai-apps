/**
 * Following face resolver.
 *
 * Joins user-owned `followed_teams` with the upstream-mirrored `cache_teams`
 * to render a list of followed-team rows. No params, no refresh: this is
 * pure read of two local tables. Mutations happen via the `follow_team` /
 * `unfollow_team` tools (LLM-mediated).
 */

import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { asc, eq } from 'drizzle-orm'
import { cache_teams, followed_teams } from '../../schema.js'
import { LEAGUE_LABEL, type LeagueKey } from '../../context.js'

export function resolve({ db }: { db: BetterSQLite3Database }) {
  const rows = db
    .select({
      id: cache_teams.id,
      league: cache_teams.league,
      name: cache_teams.name,
      logo: cache_teams.logo_url,
      record: cache_teams.record,
      followed_at: followed_teams.followed_at,
    })
    .from(followed_teams)
    .innerJoin(cache_teams, eq(followed_teams.team_id, cache_teams.id))
    .orderBy(asc(cache_teams.league), asc(cache_teams.name))
    .all()

  const teams = rows.map((r) => ({
    id: String(r.id ?? ''),
    league: String(r.league ?? ''),
    league_label: LEAGUE_LABEL[String(r.league ?? '').toLowerCase() as LeagueKey] ?? String(r.league ?? '').toUpperCase(),
    name: String(r.name ?? ''),
    logo: String(r.logo ?? ''),
    record: String(r.record ?? ''),
  }))

  return {
    title: 'Following',
    teams,
    count: teams.length,
    empty: {
      shown: teams.length === 0,
      message: 'You aren\'t following any teams yet. Try asking "follow the Maple Leafs" or "follow the Lakers".',
    },
  }
}
