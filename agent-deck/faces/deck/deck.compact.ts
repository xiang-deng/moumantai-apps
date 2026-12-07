/**
 * Deck face — compact (Wear OS 480x480 round & Rokid Glasses 320x426dp HUD, v0.6).
 *
 * Strictly centered for circular Watch screens & Rokid optical sweet spot:
 *   - Question hero opens Session detail ([Answer]) so long options are read
 *     and selected cleanly from a full-width vertical list (never truncated pills).
 *   - Approval hero keeps crisp fixed 1-word [Allow] [Deny].
 *   - Idle/Working hero keeps [Follow Up] [Sync].
 *
 * Root column has 4 direct children (<= 6 compact limit). All icons verified in MaterialIcons.kt.
 */

import { defineFace } from '@moumantai/app'
import {
  scaffold,
  column,
  row,
  card,
  text,
  icon,
  button,
  list,
  listItem,
  pathRef,
  invokeTool,
  BodyKind,
} from '@moumantai/app/ui'

import { resolve, deckParams, deckViewToolDescription } from './deck.resolve.ts'

export default defineFace({
  id: 'deck',
  label: 'Sessions',
  position: 0,
  kind: 'compact',
  params: deckParams,
  viewToolDescription: deckViewToolDescription,
  resolve,
  components: [
    scaffold('root', { body: 'content', body_kind: BodyKind.LIST }),
    column(
      'content',
      ['hero_card', 'other_sessions', 'empty_msg', 'empty_actions'],
      {
        spacing: 8,
        padding: 8,
        horizontal_alignment: 'center',
      },
    ),

    // 1. Focal session card
    card('hero_card', ['hero_col'], {
      visible: pathRef('/hero/has_any'),
      emphasis: 'elevated',
      tone: 'default',
      action: invokeTool('view_session', {
        session_key: pathRef('/hero/session_key'),
      }),
    }),
    column(
      'hero_col',
      [
        'hero_top',
        'hero_line',
        'hero_question_actions',
        'hero_approval_actions',
        'hero_idle_actions',
      ],
      {
        spacing: 6,
        horizontal_alignment: 'center',
      },
    ),
    row('hero_top', ['hero_icon', 'hero_left', 'hero_right'], {
      spacing: 6,
      horizontal_arrangement: 'center',
      vertical_alignment: 'center',
    }),
    icon('hero_icon', pathRef('/hero/icon'), {
      size: 16,
      color: pathRef('/hero/icon_color'),
    }),
    text('hero_left', pathRef('/hero/header_left'), {
      typography: 'labelMedium',
      font_weight: 'bold',
      text_align: 'center',
    }),
    text('hero_right', pathRef('/hero/header_right'), {
      typography: 'labelSmall',
      font_weight: 'bold',
      text_align: 'center',
    }),
    text('hero_line', pathRef('/hero/line'), {
      typography: 'bodyMedium',
      text_align: 'center',
    }),

    // 1a. Question actions: open full Session detail to read & pick from vertical list
    row('hero_question_actions', ['hero_q_open', 'hero_q_sync'], {
      spacing: 8,
      horizontal_arrangement: 'center',
      visible: pathRef('/hero/has_question'),
    }),
    button('hero_q_open', 'Answer', {
      emphasis: 'primary',
      tone: 'accent',
      action: invokeTool('view_session', {
        session_key: pathRef('/hero/session_key'),
      }),
    }),
    button('hero_q_sync', 'Sync', {
      emphasis: 'standard',
      action: invokeTool('refresh_sessions'),
    }),

    // 1b. Approval actions ([Allow] [Deny])
    row('hero_approval_actions', ['hero_allow_btn', 'hero_deny_btn'], {
      spacing: 8,
      horizontal_arrangement: 'center',
      visible: pathRef('/hero/has_approval'),
    }),
    button('hero_allow_btn', 'Allow', {
      emphasis: 'primary',
      tone: 'accent',
      action: invokeTool('approve_request', {
        request_id: pathRef('/hero/interaction_id'),
      }),
    }),
    button('hero_deny_btn', 'Deny', {
      emphasis: 'standard',
      tone: 'error',
      action: invokeTool('deny_request', {
        request_id: pathRef('/hero/interaction_id'),
      }),
    }),

    // 1c. Idle / Running actions ([Follow Up] [Sync])
    row('hero_idle_actions', ['hero_reply_btn', 'hero_sync_btn'], {
      spacing: 8,
      horizontal_arrangement: 'center',
      visible: pathRef('/hero/has_idle_session'),
    }),
    button('hero_reply_btn', 'Follow Up', {
      emphasis: 'primary',
      tone: 'accent',
      action: invokeTool(
        'send_prompt',
        { session_key: pathRef('/hero/session_key') },
        { askAgent: 'What follow-up should I send to the agent?' },
      ),
    }),
    button('hero_sync_btn', 'Sync', {
      emphasis: 'standard',
      action: invokeTool('refresh_sessions'),
    }),

    // 2. Up to 2 other sessions below (List -> Detail)
    list('other_sessions', '/sessions_other_compact', 'other_row', {
      visible: pathRef('/has_other_compact'),
    }),
    listItem('other_row', pathRef('$.headline'), {
      supporting: pathRef('$.supporting'),
      leading_icon: pathRef('$.leading_icon'),
      trailing_content: 'other_trailing',
      action: invokeTool('view_session', {
        session_key: pathRef('$.session_key'),
      }),
    }),
    text('other_trailing', pathRef('$.trailing'), {
      typography: 'labelSmall',
    }),

    // 3 & 4. Centered empty state
    text('empty_msg', pathRef('/empty_message'), {
      typography: 'bodySmall',
      text_align: 'center',
      visible: pathRef('/is_empty'),
    }),
    row('empty_actions', ['empty_demo_btn', 'empty_sync_btn'], {
      spacing: 8,
      horizontal_arrangement: 'center',
      visible: pathRef('/is_empty'),
    }),
    button('empty_demo_btn', 'Demo', {
      emphasis: 'primary',
      tone: 'accent',
      action: invokeTool('simulate_session'),
    }),
    button('empty_sync_btn', 'Sync', {
      emphasis: 'standard',
      action: invokeTool('refresh_sessions'),
    }),
  ],
})
