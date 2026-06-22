/**
 * Scoreboard plugin app — sports scores viewer.
 *
 * Three faces: scoreboard (list), game (detail with face-bound refresh),
 * following (followed-team list). Backed by ESPN's unofficial public API.
 */

import type { AppDefinition } from 'moumantai'
import { resolve } from 'path'
import { fileURLToPath } from 'url'

import { manifest } from './manifest.js'
import { config } from './config.js'
import { context } from './context.js'
import * as schema from './schema.js'

import refreshGames from './refresh-tasks/refresh-games.js'

import followTeam from './tools/follow-team.js'
import unfollowTeam from './tools/unfollow-team.js'
import searchTeams from './tools/search-teams.js'
import listFollowedTeams from './tools/list-followed-teams.js'
import refreshScoreboardTool from './tools/refresh-scoreboard.js'
import refreshGameDetailTool from './tools/refresh-game-detail.js'

import scoreboardFace from './faces/scoreboard/scoreboard.compact.js'
import gameFace from './faces/game/game.compact.js'
import followingFace from './faces/following/following.compact.js'

const __dirname = fileURLToPath(new URL('.', import.meta.url))

export function createScoreboardDef(): AppDefinition {
  return {
    manifest,
    schema,
    migrationsFolder: resolve(__dirname, 'drizzle'),
    config,
    context,
    upstream: { maxRequestsPerMinute: 60 },
    refreshTasks: [refreshGames],
    tools: [
      followTeam,
      unfollowTeam,
      searchTeams,
      listFollowedTeams,
      refreshScoreboardTool,
      refreshGameDetailTool,
    ],
    faces: [scoreboardFace, gameFace, followingFace],
    skill: 'You manage live game scores across US sports (NHL, NBA, NFL, MLB) and soccer (FIFA World Cup, MLS). ' +
      'To show a different day, call view_scoreboard with dayOffset (0 = today, -1 = yesterday, 1 = tomorrow, up to ±7); to switch league pass `league`. ' +
      'Use search_teams to resolve a user-spoken team name to an id before calling follow_team or unfollow_team. ' +
      'Use refresh_scoreboard if the user asks for fresh data or the staleness chip indicates the cache is old. ' +
      'When the user expresses a league preference (e.g., "I prefer NBA" or "show me the World Cup"), update default_league via update_context.',
  }
}
