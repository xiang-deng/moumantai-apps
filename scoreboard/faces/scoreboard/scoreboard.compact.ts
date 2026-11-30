/**
 * Scoreboard face — compact variant (watch / IoT / narrow web).
 *
 * No TopBar. The on-screen stepper changes LEAGUE (a 6-league chip row
 * overflows a round watch); the day defaults to today and is changed via chat.
 * Sections (Live/Scheduled/Final) collapse when empty. `paramsMerge: 'merge'`
 * so a partial call (e.g. `{dayOffset: -1}`) keeps the current league.
 */

import { defineFace } from '@moumantai/app'
import { scaffold, column, emptyState, pathRef } from '@moumantai/app/ui'
import { resolve } from './scoreboard.resolve.ts'
import { scoreboardCompactBody } from './scoreboard.parts.ts'
import { LEAGUE_KEYS_PROMPT } from '../../leagues.ts'

const BODY_CHILDREN = [
  'header_col',
  'live_section',
  'later_section',
  'final_section',
  'empty_state',
]

export default defineFace({
  id: 'scoreboard',
  label: 'Scoreboard',
  position: 0,
  kind: 'compact',
  params: {
    dayOffset: {
      type: 'number',
      description: 'Day to show, relative to today (0 = today, -1 = yesterday, 1 = tomorrow; ±7). Defaults to today.',
    },
    league: {
      type: 'string',
      description: `League to focus: ${LEAGUE_KEYS_PROMPT}. Defaults to context default_league.`,
    },
  },
  paramsMerge: 'merge',
  viewToolDescription:
    `Show the Sports scoreboard. Pass \`dayOffset\` (integer days from today, 0=today, ±7) and/or \`league\` (${LEAGUE_KEYS_PROMPT}) to switch view. Either field merges into the current view, so passing only \`dayOffset\` keeps the current league. Pass \`null\` for a field to reset it (e.g. \`{dayOffset: null}\` → today).`,
  resolve,
  components: [
    scaffold('root', { body: 'content' }),
    column('content', BODY_CHILDREN, { spacing: 10, padding: 12 }),
    ...scoreboardCompactBody(),
    ...emptyState('empty_state', pathRef('/empty/message'), {
      visible: pathRef('/empty/shown'),
    }),
  ],
})
