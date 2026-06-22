/**
 * Scoreboard league registry — the single source of truth for which
 * competitions the app shows and how each maps to ESPN's API.
 *
 * Each entry carries a display `label` plus the two ESPN URL path segments
 * (`sport`, `slug`): `.../sports/<sport>/<slug>/scoreboard`. Adding a league is
 * a one-line edit here — the faces, tools, refresh loop, and param validators
 * all derive from this map.
 *
 * Team-id namespace is scoped to the SPORT, not the league: ESPN reuses numeric
 * ids across sports (id "15" is a different team in hockey/baseball/basketball/
 * football) but keeps ONE id per club/nation across every competition within a
 * sport (e.g. soccer id 20232 is Inter Miami in MLS, the Champions Cup, …).
 * `teamIdFor` in sources/espn.ts therefore prefixes by sport, sourced from here.
 */

export interface LeagueSource {
  /** Display label, e.g. "World Cup". */
  label: string
  /** ESPN sport path segment, e.g. "soccer". Also the team-id prefix. */
  sport: string
  /** ESPN league slug path segment, e.g. "fifa.world". */
  slug: string
}

/** Canonical league set. Key order is the chip order shown in faces. */
export const LEAGUE_REGISTRY = {
  nhl: { label: 'NHL', sport: 'hockey', slug: 'nhl' },
  nba: { label: 'NBA', sport: 'basketball', slug: 'nba' },
  nfl: { label: 'NFL', sport: 'football', slug: 'nfl' },
  mlb: { label: 'MLB', sport: 'baseball', slug: 'mlb' },
  wc: { label: 'World Cup', sport: 'soccer', slug: 'fifa.world' },
  mls: { label: 'MLS', sport: 'soccer', slug: 'usa.1' },
} as const satisfies Record<string, LeagueSource>

export type LeagueKey = keyof typeof LEAGUE_REGISTRY
/** Alias retained for source-module call sites that historically said `League`. */
export type League = LeagueKey

/** League keys in display/chip order. */
export const LEAGUES = Object.keys(LEAGUE_REGISTRY) as LeagueKey[]

export const LEAGUE_LABEL = Object.fromEntries(
  LEAGUES.map((k) => [k, LEAGUE_REGISTRY[k].label]),
) as Record<LeagueKey, string>

/** League key → ESPN sport segment (also the team-id prefix). */
export const SPORT_BY_LEAGUE = Object.fromEntries(
  LEAGUES.map((k) => [k, LEAGUE_REGISTRY[k].sport]),
) as Record<LeagueKey, string>

/** League key → ESPN slug segment (== key for US sports; differs for soccer). */
export const SLUG_BY_LEAGUE = Object.fromEntries(
  LEAGUES.map((k) => [k, LEAGUE_REGISTRY[k].slug]),
) as Record<LeagueKey, string>

/** "nhl | nba | nfl | mlb | wc | mls" — for LLM-facing tool/param descriptions. */
export const LEAGUE_KEYS_PROMPT = LEAGUES.join(' | ')
