/**
 * `refresh_games` — app-level refresh task.
 *
 * Fetches a rolling date window (±`NAV_WINDOW_DAYS`, plus a 1-day fetch pad)
 * for every league in parallel via one ranged ESPN request each, upserts games
 * + teams, and lazily caches logos. The window populates past/upcoming days so
 * the scoreboard's day-stepper can slice any day with no per-navigation fetch.
 * Body is exported as `runRefreshGames` so the manual `refresh_scoreboard` tool
 * shares the same implementation.
 *
 * Cadence (Profile B), keyed on TODAY's games only: live=10s, kickoff=30s,
 * pregame=5m, today=15m, done=1h, idle=2h.
 */

import { defineRefreshTask, type HttpClient } from '@moumantai/app'
import { inArray, lt, sql } from 'drizzle-orm'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { createHash } from 'node:crypto'
import { fetchScoreboard, type DateWindow, type League, type ParsedTeam, type ParsedGame } from '../sources/espn.ts'
import { LEAGUES, NAV_WINDOW_DAYS } from '../context.ts'
import { cache_games, cache_teams, cache_game_detail } from '../schema.ts'
import { buildConflictUpdateColumns } from '../lib/drizzle-helpers.ts'
import { appRefreshContext, type CacheAsset } from '../lib/refresh-ctx.ts'

/** Days of historical games to keep in cache_games. Older rows are pruned
 *  at the top of every refresh tick to bound long-uptime DB growth. */
const CACHE_GAMES_RETENTION_DAYS = 30

const DAY_MS = 86_400_000
/** Fetch one day wider than the navigable window each side, so ESPN's own
 *  date-bucketing (≈ET) can't drop a navigable UTC edge-day. */
const FETCH_PAD_DAYS = 1

export interface RunRefreshGamesOptions {
  db: BetterSQLite3Database
  http: HttpClient
  cacheAsset?: CacheAsset
  leagues?: readonly League[]
  /** When set, used as "now" for window + nextRun thresholds (testing). */
  nowMs?: number
}

export interface RunRefreshGamesResult {
  totalGames: number
  totalTeams: number
  perLeague: Record<League, { games: number; teams: number; error?: string }>
  /** Suggested next interval (Profile B), e.g. '10s' / '15m' / '2h'. */
  nextRun: string
  /**
   * Hash of rendering-relevant game fields (status, score, period, clock,
   * start_time, venue, round) across the whole window. The framework skips the
   * broadcast when two consecutive ticks produce the same hash.
   */
  fingerprint: string
}

/**
 * Run one fetch-and-upsert pass over the rolling window. Per-league errors
 * don't block other leagues; each failure is surfaced in `perLeague[<league>].error`.
 */
export async function runRefreshGames(opts: RunRefreshGamesOptions): Promise<RunRefreshGamesResult> {
  const leagues = opts.leagues ?? LEAGUES
  const nowMs = opts.nowMs ?? Date.now()
  const fetchedAt = Math.floor(nowMs / 1000)
  const window = windowFor(nowMs)
  const todayYmd = new Date(nowMs).toISOString().slice(0, 10)  // UTC, matches g.date

  // Prune before fetching to bound DB growth and keep the working set small.
  pruneOldGames(opts.db, nowMs)

  const perLeague: RunRefreshGamesResult['perLeague'] = {} as never
  let totalGames = 0
  let totalTeams = 0
  // Only today's games drive the live cadence (past = final, future = pre).
  const todaysGames: { status: string; start_time: string }[] = []
  // Sorted by id before hashing so fetch order doesn't perturb the hash.
  const fingerprintRows: Array<[string, string, string | null, string | null, number, number, string, string | null, string | null]> = []

  await Promise.all(
    leagues.map(async (league) => {
      try {
        const payload = await fetchScoreboard(opts.http, league, window)
        await upsertTeams(opts.db, opts.cacheAsset, payload.teams, fetchedAt)
        upsertGames(opts.db, payload.games, fetchedAt)
        for (const g of payload.games) {
          if (g.date === todayYmd) todaysGames.push({ status: g.status, start_time: g.start_time })
          fingerprintRows.push([
            g.id, g.status, g.period, g.clock, g.home_score, g.away_score, g.start_time, g.venue, g.round,
          ])
        }
        perLeague[league] = { games: payload.games.length, teams: payload.teams.length }
        totalGames += payload.games.length
        totalTeams += payload.teams.length
      } catch (err) {
        perLeague[league] = {
          games: 0,
          teams: 0,
          error: err instanceof Error ? err.message : String(err),
        }
      }
    }),
  )

  const allFailed = leagues.every((l) => perLeague[l]?.error !== undefined)
  const nextRun = computeNextRun(todaysGames, opts.nowMs ?? Date.now(), allFailed)
  fingerprintRows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
  const fingerprint = createHash('sha1').update(JSON.stringify(fingerprintRows)).digest('hex')
  return { totalGames, totalTeams, perLeague, nextRun, fingerprint }
}

/** UTC `[now − (window+pad), now + (window+pad)]`. */
function windowFor(nowMs: number): DateWindow {
  const span = (NAV_WINDOW_DAYS + FETCH_PAD_DAYS) * DAY_MS
  return { from: new Date(nowMs - span), to: new Date(nowMs + span) }
}

/**
 * Drop `cache_games` rows older than `CACHE_GAMES_RETENTION_DAYS`.
 *
 * The app DB connection enforces foreign keys (drizzle turns `PRAGMA
 * foreign_keys` ON when it opens the connection) and
 * `cache_game_detail.game_id` references `cache_games.id`, so child detail
 * rows MUST be deleted before their parent games — deleting a referenced
 * parent first throws `FOREIGN KEY constraint failed` and aborts the whole
 * refresh tick (which silently freezes the cache once games age out).
 */
function pruneOldGames(db: BetterSQLite3Database, nowMs: number): void {
  const cutoff = new Date(nowMs - CACHE_GAMES_RETENTION_DAYS * DAY_MS).toISOString().slice(0, 10)
  // Child first: detail rows for the games we're about to prune.
  db.delete(cache_game_detail)
    .where(sql`${cache_game_detail.game_id} IN (SELECT id FROM ${cache_games} WHERE ${cache_games.date} < ${cutoff})`)
    .run()
  // Then the parent games.
  db.delete(cache_games).where(lt(cache_games.date, cutoff)).run()
  // Defensive sweep: clear any detail rows orphaned by other code paths.
  db.delete(cache_game_detail)
    .where(sql`${cache_game_detail.game_id} NOT IN (SELECT id FROM ${cache_games})`)
    .run()
}

async function upsertTeams(
  db: BetterSQLite3Database,
  cacheAsset: CacheAsset | undefined,
  teams: ParsedTeam[],
  fetchedAt: number,
): Promise<void> {
  if (teams.length === 0) return

  // Batch-load existing logos in one round-trip; only fetch remote logos for new teams.
  const existing = db.select({ id: cache_teams.id, logo_url: cache_teams.logo_url })
    .from(cache_teams)
    .where(inArray(cache_teams.id, teams.map((t) => t.id)))
    .all()
  const existingLogos = new Map(existing.map((r) => [r.id, r.logo_url]))

  const rows: Array<typeof cache_teams.$inferInsert> = await Promise.all(
    teams.map(async (t) => {
      let logo_url: string | null = null
      const cached = existingLogos.get(t.id)
      if (cached && cached.startsWith('/apps/scoreboard/assets/')) {
        logo_url = cached
      } else if (t.remote_logo_url && cacheAsset) {
        try {
          logo_url = await cacheAsset(t.remote_logo_url)
        } catch {
          logo_url = null  // non-fatal; persist without logo
        }
      }
      return {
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
      }
    }),
  )

  db.insert(cache_teams)
    .values(rows)
    .onConflictDoUpdate({
      target: cache_teams.id,
      set: buildConflictUpdateColumns(cache_teams, [
        'name', 'abbreviation', 'short_name', 'logo_url',
        'primary_color', 'secondary_color', 'record', 'fetched_at',
      ]),
    })
    .run()
}

function upsertGames(
  db: BetterSQLite3Database,
  games: ParsedGame[],
  fetchedAt: number,
): void {
  if (games.length === 0) return

  const rows = games.map((g) => ({
    id: g.id,
    league: g.league,
    date: g.date,
    status: g.status,
    period: g.period,
    clock: g.clock,
    home_team_id: g.home_team_id,
    away_team_id: g.away_team_id,
    home_score: g.home_score,
    away_score: g.away_score,
    start_time: g.start_time,
    venue: g.venue,
    round: g.round,
    fetched_at: fetchedAt,
  }))

  // Mutable cols only (league/home_team_id/date are immutable on conflict).
  // start_time + venue are updated — ESPN occasionally relocates games; round
  // can become known after the first fetch (e.g. once a knockout is seeded).
  db.insert(cache_games)
    .values(rows)
    .onConflictDoUpdate({
      target: cache_games.id,
      set: buildConflictUpdateColumns(cache_games, [
        'status', 'period', 'clock', 'home_score', 'away_score',
        'start_time', 'venue', 'round', 'fetched_at',
      ]),
    })
    .run()
}

/**
 * Profile B cadence — see `agents.md` external-data section. Receives only
 * TODAY's games (the caller filters), so future "pre" games in the window
 * don't force fast polling; an empty list means nothing live today → idle.
 */
function computeNextRun(
  games: { status: string; start_time: string }[],
  nowMs: number,
  allLeaguesFailed: boolean,
): string {
  const KICKOFF_WINDOW_MS = 5 * 60_000
  const PREGAME_WINDOW_MS = 60 * 60_000
  // All leagues failed: retry at 5m rather than 2h so transient outages recover faster.
  if (allLeaguesFailed) return '5m'
  if (games.length === 0) return '2h'

  let anyLive = false
  let anyKickoff = false
  let anyPregame = false
  let anyToday = false
  let allFinal = true
  for (const g of games) {
    if (g.status === 'live') { anyLive = true; allFinal = false }
    else if (g.status === 'pre') {
      allFinal = false
      anyToday = true
      const startMs = Date.parse(g.start_time)
      if (!Number.isNaN(startMs)) {
        const delta = startMs - nowMs
        if (delta > 0 && delta < KICKOFF_WINDOW_MS) anyKickoff = true
        else if (delta > 0 && delta < PREGAME_WINDOW_MS) anyPregame = true
      }
    } else if (g.status === 'final') {
      // counted toward allFinal
    } else {
      allFinal = false
    }
  }
  if (anyLive) return '10s'
  if (anyKickoff) return '30s'
  if (anyPregame) return '5m'
  if (anyToday) return '15m'
  if (allFinal) return '1h'
  return '15m'
}

export default defineRefreshTask({
  id: 'refresh_games',
  every: '15m',
  mountedOnly: true,
  // warmup fires one tick on first mount — ensures data is present before
  // the first resolver call (no empty-cache flash).
  run: async (ctx) => {
    const { db, http, cacheAsset } = appRefreshContext(ctx)
    // No `http` grant, nothing to fetch: the cache keeps serving what it has.
    if (!http) return {}
    const result = await runRefreshGames({ db, http, cacheAsset })
    return { nextRun: result.nextRun, fingerprint: result.fingerprint }
  },
})
