/**
 * Scoreboard app Drizzle schema.
 *
 * Three upstream-mirrored tables (`cache_*` prefix per agents.md Rule 1)
 * and one user-owned table (`followed_teams`).
 *
 * Generate migrations: `npm run migrate-gen` (= `moumantai app migrate-gen .`)
 */

import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core'

// --- Upstream-mirrored ------------------------------------------------------

export const cache_games = sqliteTable('cache_games', {
  id: text('id').primaryKey(),                       // ESPN gameId
  league: text('league').notNull(),                  // registry key: 'nba'|'nfl'|'nhl'|'mlb'|'epl'
  date: text('date').notNull(),                      // YYYY-MM-DD (UTC slice of start_time)
  status: text('status').notNull(),                  // 'pre' | 'live' | 'final' | 'postponed'
  period: text('period'),                            // '1st' | '2nd Half' | 'OT' (display)
  clock: text('clock'),                              // '13:18' | "61'" | '' (pre)
  home_team_id: text('home_team_id').notNull(),      // sport-prefixed, e.g. 'soccer-627'
  away_team_id: text('away_team_id').notNull(),
  home_score: integer('home_score').notNull().default(0),
  away_score: integer('away_score').notNull().default(0),
  start_time: text('start_time').notNull(),          // ISO 8601 UTC
  venue: text('venue'),
  round: text('round'),                              // 'Group F' | 'Round of 16' (soccer); null for league play
  fetched_at: integer('fetched_at').notNull(),       // unix seconds
}, (t) => [
  // `pruneOldGames` runs a `WHERE date < <cutoff>` DELETE every tick;
  // without this index it's a full scan at 10s live-game cadence.
  index('cache_games_date_idx').on(t.date),
])

export const cache_teams = sqliteTable('cache_teams', {
  id: text('id').primaryKey(),                       // ESPN teamId
  league: text('league').notNull(),
  name: text('name').notNull(),                      // "Toronto Maple Leafs"
  abbreviation: text('abbreviation').notNull(),      // "TOR"
  short_name: text('short_name').notNull(),          // "Maple Leafs"
  logo_url: text('logo_url'),                        // /apps/scoreboard/assets/<hash>.png
  primary_color: text('primary_color'),              // '#003E7E'
  secondary_color: text('secondary_color'),
  record: text('record'),                            // '9-6-2' (display string)
  fetched_at: integer('fetched_at').notNull(),
})

export const cache_game_detail = sqliteTable('cache_game_detail', {
  game_id: text('game_id').primaryKey().references(() => cache_games.id),
  status_detail: text('status_detail'),              // "1st Period - 13:18 left"
  last_play: text('last_play'),                      // "Maple Leafs goal by Matthews (4:32)"
  team_stats_json: text('team_stats_json'),          // {home: {...}, away: {...}}
  fetched_at: integer('fetched_at').notNull(),
})

// --- User-owned -------------------------------------------------------------

export const followed_teams = sqliteTable('followed_teams', {
  team_id: text('team_id').primaryKey().references(() => cache_teams.id),
  followed_at: integer('followed_at').notNull(),
})
