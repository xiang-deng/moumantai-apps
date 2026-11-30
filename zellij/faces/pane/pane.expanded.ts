/**
 * Pane (detail) face — expanded (phone/tablet/web).
 *
 * TopBar with the resolved title + header row + line-by-line viewport list
 * + empty-state card.
 *
 * Face-bound refresh is shared with the compact variant via `PANE_REFRESH`
 * re-exported from `pane.compact.ts` — the framework dedups workers per
 * (faceId, params), so phone + watch viewing the same pane share one worker.
 */

import { defineFace } from '@moumantai/app'
import { scaffold, topBar, column, pathRef } from '@moumantai/app/ui'
import { resolve } from './pane.resolve.ts'
import { paneBody } from './pane.parts.ts'
import paneCompact, { PANE_REFRESH } from './pane.compact.ts'

const BODY_CHILDREN = [
  'header_row',
  'viewport_text',
  'empty_card',
]

export default defineFace({
  id: 'pane',
  label: 'Pane',
  position: 1,
  kind: 'expanded',
  params: paneCompact.params,
  viewToolDescription: paneCompact.viewToolDescription ?? 'Open the detail view for a specific terminal pane.',
  resolve,
  refresh: PANE_REFRESH,
  components: [
    scaffold('root', { body: 'content', top_bar: 'top' }),
    topBar('top', pathRef('/title')),
    column('content', BODY_CHILDREN, { spacing: 8, padding: 16 }),
    ...paneBody(),
  ],
})
