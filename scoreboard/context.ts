/**
 * Scoreboard app LLM-visible preferences.
 *
 * Injected into every conversation turn so the LLM knows the user's defaults
 * without re-asking. Updated via the synthesized `update_context` tool.
 */

import { z } from 'zod'
import { LEAGUES, LEAGUE_LABEL, type LeagueKey } from './leagues.js'

// The league set + labels live in the registry (leagues.ts); re-export them so
// the existing `from '../context.js'` importers (faces, tools) keep working.
export { LEAGUES, LEAGUE_LABEL, type LeagueKey }

/**
 * How many days each way the day-stepper navigates (0 = today). The resolver
 * clamps `dayOffset` to ±this; the refresh task fetches a slightly wider window
 * so the edge days are fully populated. Single source for both.
 */
export const NAV_WINDOW_DAYS = 7

// Day always defaults to today (no persisted day preference); the day-stepper
// drives it per-view. Only the league preference is persisted.
export const context = z.object({
  default_league: z.enum(LEAGUES as [LeagueKey, ...LeagueKey[]]).default('nhl').describe(
    "Default league shown when scoreboard opens. The user's preferred league.",
  ),
})

export type ScoreboardContext = z.infer<typeof context>
