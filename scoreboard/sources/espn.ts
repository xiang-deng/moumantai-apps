/**
 * ESPN unofficial public API source module.
 *
 * Endpoints:
 *   - `.../sports/{sport}/{league}/scoreboard?dates=YYYYMMDD`
 *   - `.../sports/{sport}/{league}/summary?event={gameId}`
 *
 * Pure functions: no Drizzle, no logging. Callers upsert the returned rows.
 * ESPN is undocumented and can change without notice — all parse paths fail
 * soft (return null/empty) so callers render cached state with a stale badge
 * rather than crash. Keeping this module thin means a provider swap is a
 * one-file change.
 */

import type { HttpClient } from '@moumantai/app'
import { type League, SPORT_BY_LEAGUE, SLUG_BY_LEAGUE } from '../leagues.ts'

// --- Types (typed cache rows; pure shape) -----------------------------------

export type { League }
export type GameStatus = 'pre' | 'live' | 'final' | 'postponed'

export interface ParsedGame {
  id: string
  league: League
  /**
   * Game date in UTC (`YYYY-MM-DD` slice of `start_time`). Resolvers that
   * filter by "today"/"yesterday" must compute the same UTC slice from
   * `Date.now()` so the convention matches end-to-end.
   */
  date: string
  status: GameStatus
  period: string | null         // display string
  clock: string | null
  home_team_id: string
  away_team_id: string
  home_score: number
  away_score: number
  start_time: string            // ISO UTC
  venue: string | null
  /**
   * Stage/round label from ESPN's `altGameNote`, e.g. "Group F" / "Round of 16"
   * (soccer tournaments). Null for league play that doesn't supply one.
   */
  round: string | null
}

export interface ParsedTeam {
  id: string
  league: League
  name: string                  // "Toronto Maple Leafs"
  abbreviation: string          // "TOR"
  short_name: string            // "Maple Leafs"
  remote_logo_url: string | null  // upstream URL — caller calls cacheAsset on this
  primary_color: string | null
  secondary_color: string | null
  record: string | null
}

export interface ParsedGameDetail {
  game_id: string
  status_detail: string | null
  last_play: string | null
  team_stats_json: string | null
}

export interface ScoreboardPayload {
  games: ParsedGame[]
  teams: ParsedTeam[]
}

export interface SummaryPayload {
  game: ParsedGame | null
  teams: ParsedTeam[]
  detail: ParsedGameDetail | null
}

// --- League → URL path mapping ----------------------------------------------

// `SPORT_BY_LEAGUE` / `SLUG_BY_LEAGUE` come from the league registry (leagues.ts).
// For US sports slug === key; soccer differs (epl → eng.1).

const ESPN_BASE = 'https://site.api.espn.com/apis/site/v2/sports'

function scoreboardUrl(league: League, dateYYYYMMDD?: string): string {
  const params = dateYYYYMMDD ? `?dates=${dateYYYYMMDD}` : ''
  return `${ESPN_BASE}/${SPORT_BY_LEAGUE[league]}/${SLUG_BY_LEAGUE[league]}/scoreboard${params}`
}

function summaryUrl(league: League, gameId: string): string {
  return `${ESPN_BASE}/${SPORT_BY_LEAGUE[league]}/${SLUG_BY_LEAGUE[league]}/summary?event=${gameId}`
}

// --- Fetch + parse ----------------------------------------------------------

/** A `[from, to]` UTC date window (inclusive) for a ranged scoreboard fetch. */
export interface DateWindow {
  from: Date
  to: Date
}

/**
 * Fetch a scoreboard. With no arg → ESPN's current-day slate. With a `Date` →
 * that single day. With a `{from, to}` window → fetches single days centered
 * on the window midpoint (`yesterday`, `today`, `tomorrow`) because ESPN's
 * `/scoreboard` rejects multi-day `?dates=START-END` ranges with HTTP 400.
 * Dates are formatted in UTC to match the resolver's date bucketing.
 */
export async function fetchScoreboard(
  http: HttpClient,
  league: League,
  when?: Date | DateWindow,
): Promise<ScoreboardPayload> {
  if (when && !(when instanceof Date)) {
    return fetchWindowByDay(http, league, when)
  }
  const url = scoreboardUrl(league, datesParam(when))
  const res = await http.fetch(url)
  if (!res.ok) {
    throw new Error(`ESPN scoreboard ${league}: HTTP ${res.status}`)
  }
  const body = (await res.json()) as EspnScoreboardResponse
  return parseScoreboard(body, league)
}

const DAY_MS = 86_400_000

/**
 * Fallback when ESPN rejects `?dates=START-END` with 400: fetch single days
 * centered on the window midpoint (yesterday, today, tomorrow — 3 requests per
 * league, well inside the 60 req/min upstream budget) and merge results.
 */
async function fetchWindowByDay(
  http: HttpClient,
  league: League,
  window: DateWindow,
): Promise<ScoreboardPayload> {
  const midMs = Math.floor((window.from.getTime() + window.to.getTime()) / 2)
  const offsets = [-1, 0, 1]
  const days = offsets
    .map((d) => new Date(midMs + d * DAY_MS))
    .filter((d) => d.getTime() >= window.from.getTime() - DAY_MS && d.getTime() <= window.to.getTime() + DAY_MS)

  const gamesById = new Map<string, ParsedGame>()
  const teamsById = new Map<string, ParsedTeam>()
  let succeeded = 0

  await Promise.all(
    days.map(async (day) => {
      const res = await http.fetch(scoreboardUrl(league, formatDateYYYYMMDD(day)))
      if (!res.ok) return
      succeeded++
      const parsed = parseScoreboard((await res.json()) as EspnScoreboardResponse, league)
      for (const g of parsed.games) gamesById.set(g.id, g)
      for (const t of parsed.teams) teamsById.set(t.id, t)
    }),
  )

  if (succeeded === 0) {
    throw new Error(`ESPN scoreboard ${league}: single-day fallback failed`)
  }
  return {
    games: [...gamesById.values()],
    teams: [...teamsById.values()],
  }
}

/** Build the `?dates=` value: `YYYYMMDD` for a day, `YYYYMMDD-YYYYMMDD` for a window. */
function datesParam(when?: Date | DateWindow): string | undefined {
  if (!when) return undefined
  if (when instanceof Date) return formatDateYYYYMMDD(when)
  return `${formatDateYYYYMMDD(when.from)}-${formatDateYYYYMMDD(when.to)}`
}

/**
 * Fetch one game's detail (boxscore + plays). Game + teams are included
 * inline so all three tables can be upserted from a single call — enabling
 * direct navigation to the game face without scoreboard open.
 */
export async function fetchGameDetail(
  http: HttpClient,
  league: League,
  gameId: string,
): Promise<SummaryPayload> {
  const url = summaryUrl(league, gameId)
  const res = await http.fetch(url)
  if (!res.ok) {
    throw new Error(`ESPN summary ${league}/${gameId}: HTTP ${res.status}`)
  }
  const body = (await res.json()) as EspnSummaryResponse
  return parseSummary(body, league, gameId)
}

// --- Parsers (defensive against missing fields) -----------------------------

function parseScoreboard(body: EspnScoreboardResponse, league: League): ScoreboardPayload {
  const games: ParsedGame[] = []
  const teamsById = new Map<string, ParsedTeam>()

  for (const event of body.events ?? []) {
    const competition = event.competitions?.[0]
    if (!competition) continue
    const game = parseGame(event, competition, league)
    if (!game) continue
    games.push(game)

    for (const competitor of competition.competitors ?? []) {
      const team = parseTeam(competitor, league)
      if (team && !teamsById.has(team.id)) teamsById.set(team.id, team)
    }
  }

  return { games, teams: [...teamsById.values()] }
}

function parseSummary(body: EspnSummaryResponse, league: League, gameId: string): SummaryPayload {
  const event = body.header
  const competition = event?.competitions?.[0]
  if (!event || !competition) return { game: null, teams: [], detail: null }

  const game = parseGame(event, competition, league)
  const teams: ParsedTeam[] = []
  for (const competitor of competition.competitors ?? []) {
    const team = parseTeam(competitor, league)
    if (team) teams.push(team)
  }

  const status_detail = competition.status?.type?.detail ?? null
  const last_play = body.plays?.[0]?.text ?? null
  const team_stats_json = encodeTeamStats(body, competition)

  const detail: ParsedGameDetail = {
    game_id: gameId,
    status_detail,
    last_play,
    team_stats_json,
  }

  return { game, teams, detail }
}

function parseGame(
  event: EspnEvent,
  competition: EspnCompetition,
  league: League,
): ParsedGame | null {
  if (!event.id) return null
  const homeC = competition.competitors?.find((c) => c.homeAway === 'home')
  const awayC = competition.competitors?.find((c) => c.homeAway === 'away')
  if (!homeC?.team?.id || !awayC?.team?.id) return null

  const status = mapStatus(competition.status?.type?.state, competition.status?.type?.name)
  const startTime = event.date ?? competition.date ?? new Date().toISOString()
  const date = startTime.slice(0, 10)
  const period = competition.status?.period != null ? formatPeriod(competition.status.period, league) : null
  const clock = competition.status?.displayClock ?? null
  const round = parseRound(competition.altGameNote)

  return {
    id: String(event.id),
    league,
    date,
    status,
    period,
    clock,
    round,
    // Team ids are SPORT-prefixed — ESPN reuses numeric ids across sports
    // (id "15" is both an NHL and an MLB team) but keeps one id per club/nation
    // across competitions WITHIN a sport. Sport-prefix makes the cache_teams PK
    // unique AND lets a followed soccer team span all its competitions.
    // Resolvers, followed_teams, and FKs all use this prefixed form.
    home_team_id: teamIdFor(league, homeC.team.id),
    away_team_id: teamIdFor(league, awayC.team.id),
    home_score: parseInt(homeC.score ?? '0', 10) || 0,
    away_score: parseInt(awayC.score ?? '0', 10) || 0,
    start_time: startTime,
    venue: competition.venue?.fullName ?? null,
  }
}

/** Compose the cross-sport-unique team id used by cache_teams + cache_games.
 *  Prefixed by SPORT (not league) — see the note in parseGame. */
function teamIdFor(league: League, rawId: string | number): string {
  return `${SPORT_BY_LEAGUE[league]}-${String(rawId)}`
}

/**
 * ESPN puts the stage/round label in `competitions[].altGameNote`, e.g.
 * "FIFA World Cup, Group F" or "MLS, Matchweek 20". Keep the part after the
 * competition name (substring after the first ", "); fall back to the whole
 * string. Null when absent — most league play omits it.
 */
function parseRound(altGameNote: string | undefined): string | null {
  const trimmed = altGameNote?.trim()
  if (!trimmed) return null
  const sep = trimmed.indexOf(', ')
  return sep >= 0 ? trimmed.slice(sep + 2) : trimmed
}

function parseTeam(competitor: EspnCompetitor, league: League): ParsedTeam | null {
  const t = competitor.team
  if (!t?.id) return null
  const recordSummary = competitor.records?.find((r) => r.type === 'total' || r.type === 'overall')?.summary
    ?? competitor.records?.[0]?.summary
    ?? null
  return {
    id: teamIdFor(league, t.id),
    league,
    name: t.displayName ?? t.shortDisplayName ?? 'Unknown',
    abbreviation: t.abbreviation ?? '',
    short_name: t.shortDisplayName ?? t.name ?? '',
    remote_logo_url: t.logo ?? null,
    primary_color: t.color ? `#${t.color}` : null,
    secondary_color: t.alternateColor ? `#${t.alternateColor}` : null,
    record: recordSummary,
  }
}

function mapStatus(state: string | undefined, name: string | undefined): GameStatus {
  // Disrupted games (postponed/canceled/suspended/delayed) come back as
  // `state='post'` but are distinguished by `name`. Map them all to
  // `'postponed'` so the UI shows "PPD" rather than "FINAL 0–0".
  if (name && /(postpone|cancel|suspend|delay)/i.test(name)) return 'postponed'
  switch (state) {
    case 'pre': return 'pre'
    case 'in': return 'live'
    case 'post': return 'final'
    default: return 'pre'
  }
}

function formatPeriod(period: number, league: League): string {
  // Keyed on SPORT so every soccer competition (wc, mls, …) shares one branch.
  const sport = SPORT_BY_LEAGUE[league]
  if (sport === 'soccer') {
    if (period <= 1) return '1st Half'
    if (period === 2) return '2nd Half'
    if (period === 3) return 'ET'        // extra time
    return 'Penalties'
  }
  if (sport === 'hockey' || sport === 'basketball') {
    if (period <= 3) return `${period}${period === 1 ? 'st' : period === 2 ? 'nd' : 'rd'}`
    if (sport === 'hockey' && period === 4) return 'OT'
    if (sport === 'basketball' && period === 4) return '4th'
    return `OT${period - (sport === 'hockey' ? 3 : 4)}`
  }
  if (sport === 'football') {
    if (period <= 4) return `Q${period}`
    return `OT${period - 4}`
  }
  if (sport === 'baseball') {
    return `Inning ${period}`
  }
  return String(period)
}

function encodeTeamStats(body: EspnSummaryResponse, competition: EspnCompetition): string | null {
  const home = competition.competitors?.find((c) => c.homeAway === 'home')
  const away = competition.competitors?.find((c) => c.homeAway === 'away')
  // Pass stats through as-is; shape varies by sport and the face renders whatever's available.
  const teams = body.boxscore?.teams ?? []
  const homeStats = teams.find((t) => t.team?.id === home?.team?.id)?.statistics ?? null
  const awayStats = teams.find((t) => t.team?.id === away?.team?.id)?.statistics ?? null
  if (!homeStats && !awayStats) return null
  return JSON.stringify({ home: homeStats, away: awayStats })
}

// UTC so the `?dates=` window aligns with the resolver's UTC date bucketing
// (`cache_games.date` = UTC slice of `start_time`).
function formatDateYYYYMMDD(d: Date): string {
  const yyyy = d.getUTCFullYear()
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(d.getUTCDate()).padStart(2, '0')
  return `${yyyy}${mm}${dd}`
}

// --- Loose response types (defensive — ESPN may add/remove fields) ----------

interface EspnScoreboardResponse {
  events?: EspnEvent[]
}

interface EspnSummaryResponse {
  header?: EspnEvent
  plays?: { text?: string }[]
  boxscore?: {
    teams?: { team?: { id?: string }; statistics?: unknown }[]
  }
}

interface EspnEvent {
  id?: string
  date?: string
  name?: string
  competitions?: EspnCompetition[]
}

interface EspnCompetition {
  id?: string
  date?: string
  altGameNote?: string          // "FIFA World Cup, Group F" — stage/round label
  competitors?: EspnCompetitor[]
  status?: {
    period?: number
    displayClock?: string
    type?: { state?: string; name?: string; detail?: string }
  }
  venue?: { fullName?: string }
}

interface EspnCompetitor {
  homeAway?: string
  score?: string
  team?: {
    id?: string
    displayName?: string
    shortDisplayName?: string
    name?: string
    abbreviation?: string
    logo?: string
    color?: string
    alternateColor?: string
  }
  records?: { type?: string; summary?: string }[]
}
