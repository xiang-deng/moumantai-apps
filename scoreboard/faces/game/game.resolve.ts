/**
 * Game-detail face resolver.
 *
 * Reads `cache_games` + `cache_teams` (home/away) + `cache_game_detail` by
 * `game_id`. Never touches the network — the face-bound refresh populates
 * the rows (warmup fires on first mount, so direct navigation works).
 *
 * Params: `game_id` (ESPN id), `league` (needed to scope the refresh URL,
 * passed through from the scoreboard's `view_game` action).
 */

import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { eq } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import type { StalenessRecord } from 'moumantai'
import { cache_games, cache_teams, cache_game_detail } from '../../schema.js'
import { LEAGUE_LABEL, type LeagueKey } from '../../context.js'
import { stalenessChip } from '../../lib/staleness.js'

export type GameParams = {
  game_id?: string
  league?: string
}

interface TeamSide {
  id: string
  abbr: string
  name: string
  short_name: string
  logo: string
  record: string
  primary_color: string
  score_display: string
}

interface StatRow {
  label: string
  away: string
  home: string
}

export function resolve({
  db,
  params,
  selfStaleness,
}: {
  db: BetterSQLite3Database
  params: GameParams
  staleness?: (taskId: string) => StalenessRecord
  selfStaleness?: () => StalenessRecord | null
}) {
  const gameId = params.game_id ?? ''

  if (!gameId) return emptyState('Pass `game_id` to view a game.', selfStaleness, params)

  const home = alias(cache_teams, 'home_team')
  const away = alias(cache_teams, 'away_team')

  const row = db
    .select({
      id: cache_games.id,
      league: cache_games.league,
      status: cache_games.status,
      period: cache_games.period,
      clock: cache_games.clock,
      start_time: cache_games.start_time,
      venue: cache_games.venue,
      round: cache_games.round,
      home_score: cache_games.home_score,
      away_score: cache_games.away_score,
      home_id: cache_games.home_team_id,
      away_id: cache_games.away_team_id,
      home_abbr: home.abbreviation,
      home_short: home.short_name,
      home_name: home.name,
      home_logo: home.logo_url,
      home_record: home.record,
      home_primary: home.primary_color,
      away_abbr: away.abbreviation,
      away_short: away.short_name,
      away_name: away.name,
      away_logo: away.logo_url,
      away_record: away.record,
      away_primary: away.primary_color,
    })
    .from(cache_games)
    .leftJoin(home, eq(home.id, cache_games.home_team_id))
    .leftJoin(away, eq(away.id, cache_games.away_team_id))
    .where(eq(cache_games.id, gameId))
    .get()

  if (!row) {
    return emptyState(`Game ${gameId} not yet loaded — refresh in progress.`, selfStaleness, params)
  }

  const detail = db
    .select()
    .from(cache_game_detail)
    .where(eq(cache_game_detail.game_id, gameId))
    .get()

  const status = String(row.status ?? '')
  const isFinal = status === 'final' || status === 'postponed'
  const showScore = status === 'live' || isFinal

  const homeSide: TeamSide = {
    id: String(row.home_id ?? ''),
    abbr: String(row.home_abbr ?? ''),
    name: String(row.home_name ?? ''),
    short_name: String(row.home_short ?? row.home_name ?? ''),
    logo: String(row.home_logo ?? ''),
    record: String(row.home_record ?? ''),
    primary_color: String(row.home_primary ?? '#1a1a1a'),
    score_display: showScore ? String(row.home_score ?? 0) : '–',
  }
  const awaySide: TeamSide = {
    id: String(row.away_id ?? ''),
    abbr: String(row.away_abbr ?? ''),
    name: String(row.away_name ?? ''),
    short_name: String(row.away_short ?? row.away_name ?? ''),
    logo: String(row.away_logo ?? ''),
    record: String(row.away_record ?? ''),
    primary_color: String(row.away_primary ?? '#1a1a1a'),
    score_display: showScore ? String(row.away_score ?? 0) : '–',
  }

  const stats = parseTeamStats(detail?.team_stats_json ?? null)

  return {
    title: `${awaySide.short_name} @ ${homeSide.short_name}`,
    home: homeSide,
    away: awaySide,
    league_label: LEAGUE_LABEL[String(row.league ?? '').toLowerCase() as LeagueKey] ?? String(row.league ?? '').toUpperCase(),
    round: String(row.round ?? ''),
    round_shown: !!row.round,
    venue: String(row.venue ?? ''),
    venue_shown: !!row.venue,
    status_label: detail?.status_detail
      ? String(detail.status_detail)
      : composeStatusLabel(status, String(row.period ?? ''), String(row.clock ?? ''), String(row.start_time ?? '')),
    status_pill: pillFor(status),
    last_play: String(detail?.last_play ?? ''),
    last_play_shown: !!detail?.last_play && status === 'live',
    stats: { rows: stats, has: stats.length > 0 },
    empty: { shown: false, message: '' },
    staleness: stalenessChip(selfStaleness),
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function emptyState(
  message: string,
  selfStaleness: (() => StalenessRecord | null) | undefined,
  params: GameParams,
) {
  const noTeam: TeamSide = {
    id: '', abbr: '–', name: '', short_name: '–', logo: '',
    record: '', primary_color: '#1a1a1a', score_display: '',
  }
  return {
    title: 'Game',
    home: noTeam,
    away: noTeam,
    league_label: LEAGUE_LABEL[String(params.league ?? '').toLowerCase() as LeagueKey] ?? String(params.league ?? '').toUpperCase(),
    round: '',
    round_shown: false,
    venue: '',
    venue_shown: false,
    status_label: '',
    status_pill: '',
    last_play: '',
    last_play_shown: false,
    stats: { rows: [], has: false },
    empty: { shown: true, message },
    staleness: stalenessChip(selfStaleness),
  }
}

function pillFor(status: string): string {
  if (status === 'live') return 'LIVE'
  if (status === 'final') return 'FINAL'
  if (status === 'postponed') return 'PPD'
  return 'PRE'
}

function composeStatusLabel(status: string, period: string, clock: string, startTime: string): string {
  if (status === 'live') {
    if (period && clock) return `${period} · ${clock}`
    return period || clock || 'In progress'
  }
  if (status === 'final') return period || 'Final'
  if (status === 'postponed') return 'Postponed'
  const t = Date.parse(startTime)
  if (!Number.isFinite(t)) return ''
  // ET-anchored, per the same convention as scoreboard.resolve.ts.
  return `${TIME_FMT.format(new Date(t))} ET`
}

const TIME_FMT = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'America/New_York',
})

/**
 * `team_stats_json` shape (from espn.ts encodeTeamStats):
 *   { home: TeamStat[], away: TeamStat[] }
 * where each TeamStat is `{ name, displayValue, ... }`.
 *
 * Builds row-aligned `[{label, away, home}, ...]` keyed by stat name.
 * Anything we can't pair across both sides is skipped.
 */
function parseTeamStats(json: string | null): StatRow[] {
  if (!json) return []
  let parsed: unknown
  try { parsed = JSON.parse(json) } catch { return [] }
  if (typeof parsed !== 'object' || !parsed) return []
  const obj = parsed as { home?: unknown; away?: unknown }
  const homeArr = Array.isArray(obj.home) ? obj.home : []
  const awayArr = Array.isArray(obj.away) ? obj.away : []
  const homeMap = new Map<string, string>()
  for (const s of homeArr) {
    const name = pickName(s)
    const value = pickValue(s)
    if (name && value) homeMap.set(name, value)
  }
  const out: StatRow[] = []
  for (const s of awayArr) {
    const name = pickName(s)
    const value = pickValue(s)
    if (!name || !value) continue
    const homeValue = homeMap.get(name)
    if (!homeValue) continue
    out.push({ label: name, away: value, home: homeValue })
    if (out.length >= 8) break
  }
  return out
}

function pickName(s: unknown): string | null {
  if (typeof s !== 'object' || !s) return null
  const o = s as Record<string, unknown>
  const v = o.displayName ?? o.label ?? o.name
  return typeof v === 'string' ? v : null
}

function pickValue(s: unknown): string | null {
  if (typeof s !== 'object' || !s) return null
  const o = s as Record<string, unknown>
  const v = o.displayValue ?? o.value
  if (typeof v === 'string') return v
  if (typeof v === 'number') return String(v)
  return null
}

