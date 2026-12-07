/**
 * Session face — compact (Wear OS 480x480 round & Rokid Glasses 320x426dp HUD, v0.6).
 *
 * Handles long real-world agent questions & long option text cleanly:
 *   1. Header card: centered Repo + Status + concise note
 *   2. Active Question card: full readable question text (wraps cleanly) +
 *      [Voice Answer] when freeform
 *   3. Vertical selectable Option List (`listItem` rows: `1. Full option label` +
 *      supporting description) — swiping vertically on Watch or Rokid Glasses
 *      reads each full option without horizontal clipping!
 *   4. Active Approval card: command summary + centered [Allow] [Deny]
 *   5. Action row when not waiting: centered [Follow Up] + [Stop]
 *   6. Centered empty state
 *
 * Root column has 6 direct children (<= 6 compact limit). All icons verified in MaterialIcons.kt.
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

import {
  resolve,
  sessionParams,
  sessionViewToolDescription,
} from './session.resolve.ts'

export default defineFace({
  id: 'session',
  label: 'Session',
  position: 1,
  kind: 'compact',
  params: sessionParams,
  viewToolDescription: sessionViewToolDescription,
  resolve,
  components: [
    scaffold('root', { body: 'content', body_kind: BodyKind.LIST }),
    column(
      'content',
      [
        's_header_card',
        's_question_card',
        's_question_options',
        's_approval_card',
        's_action_row',
        's_empty',
      ],
      {
        spacing: 8,
        padding: 8,
        horizontal_alignment: 'center',
      },
    ),

    // 1. Centered Repo + status + latest note
    card('s_header_card', ['hdr_col'], {
      visible: pathRef('/has_session'),
    }),
    column('hdr_col', ['hdr_top', 'hdr_note'], {
      spacing: 4,
      horizontal_alignment: 'center',
    }),
    row('hdr_top', ['hdr_icon', 'hdr_repo', 'hdr_status'], {
      spacing: 6,
      horizontal_arrangement: 'center',
      vertical_alignment: 'center',
    }),
    icon('hdr_icon', pathRef('/session/status_icon'), {
      size: 16,
      color: pathRef('/session/status_color'),
    }),
    text('hdr_repo', pathRef('/session/compact_title'), {
      typography: 'titleSmall',
      font_weight: 'bold',
      text_align: 'center',
    }),
    text('hdr_status', pathRef('/session/status_label'), {
      typography: 'labelSmall',
      font_weight: 'bold',
      text_align: 'center',
    }),
    text('hdr_note', pathRef('/session/latest_note'), {
      typography: 'bodySmall',
      text_align: 'center',
    }),

    // 2. Active Question prompt card (wraps naturally vertically)
    card('s_question_card', ['sq_col'], {
      visible: pathRef('/question/has'),
      emphasis: 'elevated',
      tone: 'default',
    }),
    column('sq_col', ['sq_prompt', 'sq_freeform_row'], {
      spacing: 6,
      horizontal_alignment: 'center',
    }),
    text('sq_prompt', pathRef('/question/compact_prompt'), {
      typography: 'bodySmall',
      font_weight: 'bold',
      text_align: 'center',
    }),
    row('sq_freeform_row', ['sq_voice_btn'], {
      spacing: 8,
      horizontal_arrangement: 'center',
      visible: pathRef('/question/is_freeform'),
    }),
    button('sq_voice_btn', 'Answer', {
      emphasis: 'primary',
      tone: 'accent',
      action: invokeTool(
        'answer_question',
        { interaction_id: pathRef('/question/id') },
        { askAgent: 'What answer should I send to the agent?' },
      ),
    }),

    // 3. Vertical full-width selectable options list (handles long option labels cleanly!)
    list('s_question_options', '/question/options', 'sq_opt_row', {
      visible: pathRef('/question/has_options'),
    }),
    listItem('sq_opt_row', pathRef('$.compact_headline'), {
      supporting: pathRef('$.compact_supporting'),
      trailing_content: 'sq_opt_chevron',
      action: invokeTool('answer_question', {
        interaction_id: pathRef('$.interaction_id'),
        answer: pathRef('$.value'),
      }),
    }),
    icon('sq_opt_chevron', 'chevron_right', {
      size: 16,
      color: 'onSurfaceVariant',
    }),

    // 4. Active Approval card (fixed 1-word [Allow] [Deny])
    card('s_approval_card', ['sa_col'], {
      visible: pathRef('/approval/has'),
      emphasis: 'elevated',
      tone: 'default',
    }),
    column('sa_col', ['sa_line', 'sa_actions'], {
      spacing: 6,
      horizontal_alignment: 'center',
    }),
    text('sa_line', pathRef('/approval/compact_line'), {
      typography: 'bodySmall',
      font_weight: 'bold',
      text_align: 'center',
    }),
    row('sa_actions', ['sa_allow', 'sa_deny'], {
      spacing: 8,
      horizontal_arrangement: 'center',
    }),
    button('sa_allow', 'Allow', {
      emphasis: 'primary',
      tone: 'accent',
      action: invokeTool('approve_request', {
        request_id: pathRef('/approval/id'),
      }),
    }),
    button('sa_deny', 'Deny', {
      emphasis: 'standard',
      tone: 'error',
      action: invokeTool('deny_request', {
        request_id: pathRef('/approval/id'),
      }),
    }),

    // 5. Centered action row when not waiting ([Follow Up] + [Stop])
    row('s_action_row', ['act_reply', 'act_stop'], {
      spacing: 8,
      horizontal_arrangement: 'center',
      visible: pathRef('/is_not_waiting'),
    }),
    button('act_reply', 'Follow Up', {
      emphasis: 'primary',
      tone: 'accent',
      action: invokeTool(
        'send_prompt',
        { session_key: pathRef('/session/session_key') },
        { askAgent: 'What follow-up should I send to the agent?' },
      ),
    }),
    button('act_stop', 'Stop', {
      emphasis: 'quiet',
      tone: 'error',
      action: invokeTool('stop_session', {
        session_key: pathRef('/session/session_key'),
      }),
    }),

    // 6. Centered empty state
    text('s_empty', pathRef('/empty_message'), {
      typography: 'bodySmall',
      text_align: 'center',
      visible: pathRef('/is_empty'),
    }),
  ],
})
