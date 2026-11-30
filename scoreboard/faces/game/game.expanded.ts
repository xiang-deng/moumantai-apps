/**
 * Game face — expanded variant (phone/tablet/web): adds a TopBar.
 */

import { defineFace } from '@moumantai/app'
import { scaffold, topBar, column, pathRef } from '@moumantai/app/ui'
import { resolve } from './game.resolve.ts'
import { gameBody } from './game.parts.ts'
import gameDefault from './game.compact.ts'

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
