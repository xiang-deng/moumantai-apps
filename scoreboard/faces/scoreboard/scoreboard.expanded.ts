/**
 * Scoreboard face — expanded variant (phone/tablet/web): TopBar + body.
 */

import { defineFace } from '@moumantai/app'
import { scaffold, topBar, column } from '@moumantai/app/ui'
import { resolve } from './scoreboard.resolve.ts'
import { scoreboardBody } from './scoreboard.parts.ts'
import { LEAGUE_KEYS_PROMPT } from '../../leagues.ts'

const BODY_CHILDREN = [
  'header_row',
  'day_stepper_row',
  'league_chips_row',
  'live_section',
  'later_section',
  'final_section',
  'empty_msg',
]

export default defineFace({
  id: 'scoreboard',
  label: 'Scoreboard',
  position: 0,
  kind: 'expanded',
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
  // 'merge' so the day stepper and league chips compose: changing one dimension
  // keeps the other. Pass `null` for a field to reset it.
  paramsMerge: 'merge',
  viewToolDescription:
    `Show the Sports scoreboard. Pass \`dayOffset\` (integer days from today, 0=today, ±7) and/or \`league\` (${LEAGUE_KEYS_PROMPT}) to switch view. Either field merges into the current view, so passing only \`league\` keeps the current day. Pass \`null\` for a field to reset it (e.g. \`{dayOffset: null}\` → today).`,
  resolve,
  components: [
    scaffold('root', { body: 'content', top_bar: 'top' }),
    topBar('top', 'Sports'),
    column('content', BODY_CHILDREN, { spacing: 16, padding: 16 }),
    ...scoreboardBody({ inBodyTitle: false }),  // TopBar already shows "Sports"
  ],
})
