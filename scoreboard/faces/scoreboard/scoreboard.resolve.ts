/**
 * Scoreboard face resolver.
 *
 * Reads `cache_games` joined with `cache_teams` (home/away aliases) and
 * `followed_teams` for ONE selected day, grouped into LIVE / SCHEDULED / FINAL.
 * Never touches the network — the windowed `refresh_games` task keeps the
 * cache current across the navigable range.
 *
 * Params (both optional):
 *   - `dayOffset`: integer days from today (0 = today), clamped to ±NAV_WINDOW_DAYS.
 *   - `league`:    registry key; defaults to context default_league.
 */

import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { and, asc, eq, type SQL } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import type { StalenessRecord } from 'moumantai'
import { cache_games, cache_teams, followed_teams } from '../../schema.js'
import {
  LEAGUES, LEAGUE_LABEL, NAV_WINDOW_DAYS,
  type LeagueKey, type ScoreboardContext,
} from '../../context.js'
import { stalenessChip } from '../../lib/staleness.js'

export type ScoreboardParams = {
  dayOffset?: number
  league?: string
}

interface GameCard {
  id: string
  status: string
  status_label: string         // 'LIVE' | 'FINAL' | '7:00 PM' | 'PPD'
  status_detail: string        // '2nd Half 61'' | 'Final' | '7:00 PM ET'
  round: string                // 'Group F' | 'Round of 16' (soccer); '' otherwise
  round_shown: boolean
  home_id: string
  home_abbr: string
  home_name: string
  home_logo: string            // local cached URL or '' if missing
  home_record: string
  home_score_display: string   // '3' | '' (pre)
  home_followed: boolean
  away_id: string
  away_abbr: string
  away_name: string
  away_logo: string
  away_record: string
  away_score_display: string
  away_followed: boolean
  start_time: string
}

export function resolve({
  db,
  params,
  staleness,
  context,
}: {
  db: BetterSQLite3Database
  params: ScoreboardParams
  staleness?: (taskId: string) => StalenessRecord
  context?: Record<string, unknown>
}) {
  const ctx = (context ?? {}) as Partial<ScoreboardContext>
  const offset = normalizeOffset(params.dayOffset)
  const league = normalizeLeague(params.league, ctx.default_league)
  const now = new Date()
  const selectedYmd = dateYmd(offset, now)

  const home = alias(cache_teams, 'home_team')
  const away = alias(cache_teams, 'away_team')
  const fhome = alias(followed_teams, 'fhome')
  const faway = alias(followed_teams, 'faway')

  const filters: SQL[] = [
    eq(cache_games.league, league),
    eq(cache_games.date, selectedYmd),
  ]

  const rows = db
    .select({
      id: cache_games.id,
      status: cache_games.status,
      period: cache_games.period,
      clock: cache_games.clock,
      round: cache_games.round,
      start_time: cache_games.start_time,
      home_id: cache_games.home_team_id,
      away_id: cache_games.away_team_id,
      home_score: cache_games.home_score,
      away_score: cache_games.away_score,
      home_abbr: home.abbreviation,
      home_name: home.short_name,
      home_logo: home.logo_url,
      home_record: home.record,
      away_abbr: away.abbreviation,
      away_name: away.short_name,
      away_logo: away.logo_url,
      away_record: away.record,
      home_followed: fhome.team_id,
      away_followed: faway.team_id,
    })
    .from(cache_games)
    .leftJoin(home, eq(home.id, cache_games.home_team_id))
    .leftJoin(away, eq(away.id, cache_games.away_team_id))
    .leftJoin(fhome, eq(fhome.team_id, cache_games.home_team_id))
    .leftJoin(faway, eq(faway.team_id, cache_games.away_team_id))
    .where(and(...filters))
    .orderBy(asc(cache_games.start_time))
    .all()

  const live: GameCard[] = []
  const later: GameCard[] = []
  const final: GameCard[] = []
  for (const r of rows) {
    const card = toCard(r as Record<string, unknown>)
    if (card.status === 'live') live.push(card)
    else if (card.status === 'final' || card.status === 'postponed') final.push(card)
    else later.push(card)
  }

  const isToday = offset === 0
  const neighbors = leagueNeighbors(league)

  return {
    title: 'Sports',
    league,
    league_label: LEAGUE_LABEL[league],
    // Per-league booleans for the expanded chip row (inline, not list-driven).
    league_selection: Object.fromEntries(LEAGUES.map((k) => [k, k === league])) as Record<LeagueKey, boolean>,
    // Navigation state for the day stepper (expanded) + league stepper (compact).
    nav: {
      day_label: dayLabel(offset, selectedYmd),
      is_today: isToday,
      show_today_reset: !isToday,
      prev_offset: Math.max(-NAV_WINDOW_DAYS, offset - 1),
      next_offset: Math.min(NAV_WINDOW_DAYS, offset + 1),
      can_back: offset > -NAV_WINDOW_DAYS,
      can_forward: offset < NAV_WINDOW_DAYS,
      prev_league: neighbors.prev,
      next_league: neighbors.next,
    },
    sections: {
      live: { title: 'Live', items: live, count: live.length, has: live.length > 0 },
      later: {
        title: isToday ? 'Later today' : 'Scheduled',
        items: later,
        count: later.length,
        has: later.length > 0,
      },
      final: { title: 'Final', items: final, count: final.length, has: final.length > 0 },
    },
    empty: {
      shown: rows.length === 0,
      message: emptyMessage(offset, league),
    },
    staleness: stalenessChip(staleness, 'refresh_games'),
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function normalizeOffset(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? parseInt(raw, 10) : 0
  if (!Number.isFinite(n)) return 0
  return Math.max(-NAV_WINDOW_DAYS, Math.min(NAV_WINDOW_DAYS, Math.trunc(n)))
}

function normalizeLeague(raw: string | undefined, fallback: string | undefined): LeagueKey {
  if (raw && (LEAGUES as readonly string[]).includes(raw)) return raw as LeagueKey
  if (fallback && (LEAGUES as readonly string[]).includes(fallback)) return fallback as LeagueKey
  return 'nhl'
}

/** Neighbours in the registry order, wrapping around (for the compact league stepper). */
function leagueNeighbors(league: LeagueKey): { prev: LeagueKey; next: LeagueKey } {
  const n = LEAGUES.length
  const i = Math.max(0, LEAGUES.indexOf(league))
  return { prev: LEAGUES[(i - 1 + n) % n]!, next: LEAGUES[(i + 1) % n]! }
}

/** UTC YYYY-MM-DD for `today + offset` days — matches cache_games.date bucketing. */
function dateYmd(offset: number, now: Date): string {
  return ymd(new Date(now.getTime() + offset * 86_400_000))
}

function ymd(d: Date): string {
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

// Weekday + month + day for non-adjacent days, e.g. "Sat, Jun 21" (UTC — the
// bucketing day, not a wall-clock-shifted one).
const LABEL_FMT = new Intl.DateTimeFormat('en-US', {
  weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC',
})

function dayLabel(offset: number, selectedYmd: string): string {
  if (offset === 0) return 'Today'
  if (offset === -1) return 'Yesterday'
  if (offset === 1) return 'Tomorrow'
  return LABEL_FMT.format(new Date(`${selectedYmd}T12:00:00Z`))
}

function toCard(r: Record<string, unknown>): GameCard {
  const status = String(r.status ?? '')
  const homeScore = Number(r.home_score ?? 0)
  const awayScore = Number(r.away_score ?? 0)
  const period = (r.period as string | null) ?? ''
  const clock = (r.clock as string | null) ?? ''
  const startTime = String(r.start_time ?? '')
  const isFinal = status === 'final' || status === 'postponed'
  const showScore = status === 'live' || isFinal

  return {
    id: String(r.id ?? ''),
    status,
    status_label: statusLabel(status, period, clock, startTime),
    status_detail: statusDetail(status, period, clock, startTime),
    round: String(r.round ?? ''),
    round_shown: !!r.round,
    home_id: String(r.home_id ?? ''),
    home_abbr: String(r.home_abbr ?? ''),
    home_name: String(r.home_name ?? r.home_id ?? ''),
    home_logo: String(r.home_logo ?? ''),
    home_record: String(r.home_record ?? ''),
    home_score_display: showScore ? String(homeScore) : '',
    home_followed: !!r.home_followed,
    away_id: String(r.away_id ?? ''),
    away_abbr: String(r.away_abbr ?? ''),
    away_name: String(r.away_name ?? r.away_id ?? ''),
    away_logo: String(r.away_logo ?? ''),
    away_record: String(r.away_record ?? ''),
    away_score_display: showScore ? String(awayScore) : '',
    away_followed: !!r.away_followed,
    start_time: startTime,
  }
}

function statusLabel(status: string, period: string, clock: string, startTime: string): string {
  if (status === 'live') return clock || period || 'LIVE'
  if (status === 'final') return 'FINAL'
  if (status === 'postponed') return 'PPD'
  return formatStartClock(startTime)
}

function statusDetail(status: string, period: string, clock: string, startTime: string): string {
  if (status === 'live') {
    if (period && clock) return `${period} ${clock}`
    return period || clock || 'In progress'
  }
  if (status === 'final') return period || 'Final'
  if (status === 'postponed') return 'Postponed'
  // pre: the day is already shown by the stepper, so just the kickoff time.
  return formatStartClock(startTime)
}

// US sports times are conventionally in Eastern. Display in ET with an "ET"
// label so the reader isn't misled by the server's local timezone.
const TIME_FMT = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'America/New_York',
})

function formatStartClock(iso: string): string {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return ''
  return `${TIME_FMT.format(new Date(t))} ET`
}

function emptyMessage(offset: number, league: LeagueKey): string {
  const lbl = LEAGUE_LABEL[league]
  const when =
    offset === 0 ? 'today'
    : offset === -1 ? 'yesterday'
    : offset === 1 ? 'tomorrow'
    : `on ${dayLabel(offset, dateYmd(offset, new Date()))}`
  return `No ${lbl} games ${when}.`
}
