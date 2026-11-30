/**
 * Scoreboard plugin app — sports scores viewer.
 *
 * Three faces (scoreboard list, game detail with a face-bound refresh,
 * followed teams), each registered once per size class. Backed by ESPN's
 * unofficial public API, reached through the `http` capability's budgeted
 * client; logos land in the `assets` cache.
 */
import { defineApp } from '@moumantai/app'

import { config } from './config.ts'
import { context } from './context.ts'
import * as schema from './schema.ts'

import refreshGames from './refresh-tasks/refresh-games.ts'

import followTeam from './tools/follow-team.ts'
import unfollowTeam from './tools/unfollow-team.ts'
import searchTeams from './tools/search-teams.ts'
import listFollowedTeams from './tools/list-followed-teams.ts'
import refreshScoreboardTool from './tools/refresh-scoreboard.ts'
import refreshGameDetailTool from './tools/refresh-game-detail.ts'

import scoreboardCompact from './faces/scoreboard/scoreboard.compact.ts'
import scoreboardExpanded from './faces/scoreboard/scoreboard.expanded.ts'
import gameCompact from './faces/game/game.compact.ts'
import gameExpanded from './faces/game/game.expanded.ts'
import followingCompact from './faces/following/following.compact.ts'
import followingExpanded from './faces/following/following.expanded.ts'

export default defineApp({
  schema,
  // v1's `config` is v2's `settings`: the app's own technical knobs, persisted
  // in the settings domain. `context` is unchanged — the LLM-visible slice.
  settings: config,
  context,
  upstream: { maxRequestsPerMinute: 180 },
  refreshTasks: [refreshGames],
  tools: [
    followTeam,
    unfollowTeam,
    searchTeams,
    listFollowedTeams,
    refreshScoreboardTool,
    refreshGameDetailTool,
  ],
  faces: [
    scoreboardCompact, scoreboardExpanded,
    gameCompact, gameExpanded,
    followingCompact, followingExpanded,
  ],
  skill: 'You manage live game scores across US sports (NBA, NFL, NHL, MLB) and soccer (Premier League / EPL). ' +
    'To show a different day, call view_scoreboard with dayOffset (0 = today, -1 = yesterday, 1 = tomorrow, up to ±7); to switch league pass `league`. ' +
    'Use search_teams to resolve a user-spoken team name to an id before calling follow_team or unfollow_team. ' +
    'Use refresh_scoreboard if the user asks for fresh data or the staleness chip indicates the cache is old. ' +
    'When the user expresses a league preference (e.g., "I prefer NBA" or "show me Premier League"), update default_league via update_context.',
})
