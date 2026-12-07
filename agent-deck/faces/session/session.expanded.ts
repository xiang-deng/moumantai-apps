/**
 * Session face — expanded (Detail View — Phone & Web PWA, TopBar "Session", v0.6).
 *
 * Built for real-world long agent messages & long structured options:
 *   1. Top nav row: [Sessions] [Sync] [Stop]
 *   2. Session header card: Repo · Provider + Status + subtitle
 *   3. Active Question Section (if waiting):
 *      - Elevated card with full readable question text (wraps naturally)
 *      - Vertical full-width stacked selectable option cards (numbered `1.`, `2.`,
 *        `3.` with full option title + full description + chevron, tapping any
 *        option immediately answers!)
 *      - Centered [Type Custom Answer] button for free-text "Other"
 *   4. Active Approval Card (if waiting): full command/reason + centered [Allow] [Deny]
 *   5. Progress Strip: left-aligned "Progress" heading + compact recent tool steps
 *   6. Q&A Feed: left-aligned "Conversation" heading + full readable You / Agent cards
 *   7. Follow-Up Card: centered [Send Follow-Up] (native modal) + quick prompts
 */

import { defineFace } from '@moumantai/app'
import {
  scaffold,
  topBar,
  column,
  row,
  card,
  text,
  icon,
  chip,
  button,
  list,
  emptyState,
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
  kind: 'expanded',
  params: sessionParams,
  viewToolDescription: sessionViewToolDescription,
  resolve,
  components: [
    scaffold('root', {
      top_bar: 'top',
      body: 'content',
      body_kind: BodyKind.LIST,
    }),
    topBar('top', 'Session'),

    column(
      'content',
      [
        's_nav_row',
        's_header_card',
        's_question_card',
        's_approval_card',
        's_steps_section',
        's_turns_section',
        's_followup_card',
        's_empty',
      ],
      {
        spacing: 14,
        padding: { top: 16, start: 16, end: 16, bottom: 84 },
      },
    ),

    // 1. Clean top navigation row: [Sessions] [Sync] [Stop]
    row('s_nav_row', ['nav_back', 'nav_sync', 'nav_stop'], {
      spacing: 8,
      vertical_alignment: 'center',
    }),
    chip('nav_back', 'Sessions', {
      icon: 'arrow_back',
      action: invokeTool('view_deck'),
    }),
    chip('nav_sync', 'Sync', {
      icon: 'refresh',
      action: invokeTool('refresh_sessions'),
    }),
    chip('nav_stop', 'Stop', {
      icon: 'stop',
      visible: pathRef('/has_session'),
      action: invokeTool('stop_session', {
        session_key: pathRef('/session/session_key'),
      }),
    }),

    // 2. Session Header Card
    card('s_header_card', ['hdr_col'], {
      visible: pathRef('/has_session'),
    }),
    column('hdr_col', ['hdr_top', 'hdr_sub'], { spacing: 4 }),
    row('hdr_top', ['hdr_icon', 'hdr_title', 'hdr_status'], {
      spacing: 8,
      horizontal_arrangement: 'spaceBetween',
      vertical_alignment: 'center',
    }),
    icon('hdr_icon', pathRef('/session/status_icon'), {
      size: 20,
      color: pathRef('/session/status_color'),
    }),
    text('hdr_title', pathRef('/session/title_line'), {
      typography: 'titleMedium',
      font_weight: 'bold',
      text_align: 'start',
      weight: 1,
    }),
    text('hdr_status', pathRef('/session/status_label'), {
      typography: 'labelMedium',
      font_weight: 'bold',
    }),
    text('hdr_sub', pathRef('/session/subtitle'), {
      typography: 'bodySmall',
      text_align: 'start',
    }),

    // 3. Active Question Card (full readable prompt + vertical full-width option rows)
    card('s_question_card', ['q_col'], {
      visible: pathRef('/question/has'),
      emphasis: 'elevated',
      tone: 'default',
    }),
    column('q_col', ['q_top', 'q_prompt', 'q_options_list', 'q_other_row'], {
      spacing: 10,
    }),
    row('q_top', ['q_icon', 'q_header'], {
      spacing: 8,
      vertical_alignment: 'center',
    }),
    icon('q_icon', 'chat', { size: 18, color: 'primary' }),
    text('q_header', pathRef('/question/header'), {
      typography: 'labelLarge',
      font_weight: 'bold',
      text_align: 'start',
    }),
    text('q_prompt', pathRef('/question/prompt'), {
      typography: 'bodyMedium',
      text_align: 'start',
    }),

    // Vertical stacked option cards — scales to arbitrarily long option titles & descriptions!
    list('q_options_list', '/question/options', 'q_opt_card', {
      visible: pathRef('/question/has_options'),
    }),
    card('q_opt_card', ['q_opt_row'], {
      emphasis: 'standard',
      tone: 'default',
      action: invokeTool('answer_question', {
        interaction_id: pathRef('$.interaction_id'),
        answer: pathRef('$.value'),
      }),
    }),
    row('q_opt_row', ['q_opt_text_col', 'q_opt_chevron'], {
      spacing: 8,
      vertical_alignment: 'center',
    }),
    column('q_opt_text_col', ['q_opt_title', 'q_opt_desc'], {
      spacing: 3,
      weight: 1,
    }),
    text('q_opt_title', pathRef('$.headline'), {
      typography: 'titleSmall',
      font_weight: 'bold',
      text_align: 'start',
    }),
    text('q_opt_desc', pathRef('$.supporting'), {
      typography: 'bodySmall',
      text_align: 'start',
      visible: pathRef('$.has_description'),
    }),
    icon('q_opt_chevron', 'chevron_right', {
      size: 18,
      color: 'onSurfaceVariant',
    }),

    row('q_other_row', ['q_other_btn'], {
      spacing: 8,
      horizontal_arrangement: 'center',
    }),
    button('q_other_btn', 'Type Custom Answer', {
      icon: 'edit',
      emphasis: 'quiet',
      action: invokeTool('answer_question', {
        interaction_id: pathRef('/question/id'),
      }),
    }),

    // 4. Active Approval Card (fixed 1-word [Allow] [Deny])
    card('s_approval_card', ['a_col'], {
      visible: pathRef('/approval/has'),
      emphasis: 'elevated',
      tone: 'default',
    }),
    column('a_col', ['a_top', 'a_actions'], { spacing: 10 }),
    row('a_top', ['a_icon', 'a_line'], {
      spacing: 8,
      vertical_alignment: 'center',
    }),
    icon('a_icon', pathRef('/approval/risk_icon'), {
      size: 18,
      color: pathRef('/approval/risk_color'),
    }),
    text('a_line', pathRef('/approval/line'), {
      typography: 'bodyMedium',
      font_weight: 'bold',
      text_align: 'start',
      weight: 1,
    }),
    row('a_actions', ['a_allow', 'a_deny'], {
      spacing: 10,
      horizontal_arrangement: 'center',
    }),
    button('a_allow', 'Allow', {
      icon: 'check_circle',
      emphasis: 'primary',
      tone: 'accent',
      action: invokeTool('approve_request', {
        request_id: pathRef('/approval/id'),
      }),
    }),
    button('a_deny', 'Deny', {
      icon: 'cancel',
      emphasis: 'standard',
      tone: 'error',
      action: invokeTool('deny_request', {
        request_id: pathRef('/approval/id'),
      }),
    }),

    // 5. Progress Strip
    column('s_steps_section', ['steps_header', 'steps_card'], {
      spacing: 6,
      visible: pathRef('/has_steps'),
    }),
    text('steps_header', 'Progress', {
      typography: 'titleSmall',
      font_weight: 'bold',
      text_align: 'start',
    }),
    card('steps_card', ['steps_list'], {
      emphasis: 'standard',
      tone: 'default',
    }),
    list('steps_list', '/steps', 'step_row'),
    row('step_row', ['step_icon', 'step_text'], {
      spacing: 8,
      vertical_alignment: 'center',
    }),
    icon('step_icon', pathRef('$.icon'), {
      size: 15,
      color: pathRef('$.icon_color'),
    }),
    text('step_text', pathRef('$.line'), {
      typography: 'bodySmall',
      text_align: 'start',
      weight: 1,
    }),

    // 6. Q&A Conversation Feed (full readable multi-sentence turns)
    column('s_turns_section', ['conv_header', 'turns_list'], {
      spacing: 8,
      visible: pathRef('/has_turns'),
    }),
    text('conv_header', 'Conversation', {
      typography: 'titleSmall',
      font_weight: 'bold',
      text_align: 'start',
    }),
    list('turns_list', '/turns', 'turn_card'),
    card('turn_card', ['turn_col'], { emphasis: 'standard', tone: 'default' }),
    column('turn_col', ['turn_top', 'turn_text'], { spacing: 4 }),
    row('turn_top', ['turn_icon', 'turn_speaker', 'turn_age'], {
      spacing: 6,
      vertical_alignment: 'center',
    }),
    icon('turn_icon', pathRef('$.icon'), {
      size: 16,
      color: pathRef('$.icon_color'),
    }),
    text('turn_speaker', pathRef('$.speaker'), {
      typography: 'labelMedium',
      font_weight: 'bold',
      text_align: 'start',
      weight: 1,
    }),
    text('turn_age', pathRef('$.age'), {
      typography: 'labelSmall',
    }),
    text('turn_text', pathRef('$.text'), {
      typography: 'bodyMedium',
      text_align: 'start',
    }),

    // 7. Follow-Up Card
    card('s_followup_card', ['fu_col'], {
      visible: pathRef('/has_session'),
      emphasis: 'standard',
      tone: 'default',
    }),
    column('fu_col', ['fu_main_row', 'fu_quick_row'], {
      spacing: 10,
      horizontal_alignment: 'center',
    }),
    row('fu_main_row', ['fu_send_btn'], {
      spacing: 8,
      horizontal_arrangement: 'center',
    }),
    button('fu_send_btn', 'Send Follow-Up', {
      icon: 'send',
      emphasis: 'primary',
      tone: 'accent',
      action: invokeTool('send_prompt', {
        session_key: pathRef('/session/session_key'),
      }),
    }),
    row('fu_quick_row', ['q_status', 'q_tests', 'q_summary'], {
      spacing: 8,
      horizontal_arrangement: 'center',
    }),
    button('q_status', 'Status', {
      emphasis: 'quiet',
      action: invokeTool('send_prompt', {
        session_key: pathRef('/session/session_key'),
        prompt: 'Give me a 2-sentence status update on what you are doing right now.',
      }),
    }),
    button('q_tests', 'Run Tests', {
      emphasis: 'quiet',
      action: invokeTool('send_prompt', {
        session_key: pathRef('/session/session_key'),
        prompt: 'Run the test suite and report the results.',
      }),
    }),
    button('q_summary', 'Summarize', {
      emphasis: 'quiet',
      action: invokeTool('send_prompt', {
        session_key: pathRef('/session/session_key'),
        prompt: 'Summarize the changes and next steps in 3 short bullets.',
      }),
    }),

    // 8. Empty state
    ...emptyState('s_empty', pathRef('/empty_message'), {
      action: { label: 'Back to Sessions', action: invokeTool('view_deck') },
      visible: pathRef('/is_empty'),
    }),
  ],
})
