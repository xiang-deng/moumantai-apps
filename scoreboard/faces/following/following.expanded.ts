/**
 * Following face — expanded variant (phone/tablet/web): adds a TopBar.
 */

import { defineFace } from 'moumantai'
import { scaffold, topBar, column } from 'moumantai/ui'
import { resolve } from './following.resolve.js'
import { followingBody } from './following.parts.js'

// Drop the in-body title — the TopBar already shows "Following".
const BODY_CHILDREN = ['empty_msg', 'teams_list']

export default defineFace({
  id: 'following',
  label: 'Following',
  position: 2,
  kind: 'expanded',
  viewToolDescription:
    'Show the list of teams the user is following across all leagues.',
  resolve,
  components: [
    scaffold('root', { body: 'content', top_bar: 'top' }),
    topBar('top', 'Following'),
    column('content', BODY_CHILDREN, { spacing: 16, padding: 16 }),
    ...followingBody(),
  ],
})
