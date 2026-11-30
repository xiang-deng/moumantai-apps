/**
 * Following face — compact glance variant (watch / IoT panel / narrow web).
 *
 * No TopBar on compact (round watch has no idiomatic top bar). Two top-level
 * body children: the list of followed teams and the empty-state — well under
 * the compact-discipline ceiling of 6 children. Mutations stay in the
 * `follow_team` / `unfollow_team` tools.
 */

import { defineFace } from '@moumantai/app'
import { scaffold, column } from '@moumantai/app/ui'
import { resolve } from './following.resolve.ts'
import { followingCompactBody } from './following.parts.ts'

const BODY_CHILDREN = ['teams_list', 'empty_state']

export default defineFace({
  id: 'following',
  label: 'Following',
  position: 2,
  kind: 'compact',
  viewToolDescription:
    'Show the list of teams the user is following across all leagues.',
  resolve,
  components: [
    scaffold('root', { body: 'content' }),
    column('content', BODY_CHILDREN, { spacing: 8, padding: 12 }),
    ...followingCompactBody(),
  ],
})
