/**
 * Game face — expanded variant (phone/tablet/web): adds a TopBar.
 */

import { defineFace } from 'moumantai'
import { scaffold, topBar, column, pathRef } from 'moumantai/ui'
import { resolve } from './game.resolve.js'
import { gameBody } from './game.parts.js'
import gameDefault from './game.compact.js'

const BODY_CHILDREN = [
  'status_row',
  'hero_card',
  'venue_text',
  'last_play_card',
  'stats_section',
  'empty_msg',
]

export default defineFace({
  id: 'game',
  label: 'Game',
  position: 1,
  kind: 'expanded',
  params: gameDefault.params,
  viewToolDescription: gameDefault.viewToolDescription ?? 'Open the detail view for a specific game.',
  resolve,
  refresh: gameDefault.refresh,
  components: [
    scaffold('root', { body: 'content', top_bar: 'top' }),
    topBar('top', pathRef('/title')),
    column('content', BODY_CHILDREN, { spacing: 16, padding: 16 }),
    ...gameBody(),
  ],
})
