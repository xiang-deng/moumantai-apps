/**
 * Deck face — expanded (List View — Phone & Web PWA, TopBar "Sessions", v0.6).
 *
 * Clean, scannable List -> Detail design that scales to long messages & options:
 *   - Filter & action row: [All] [DSH] [Claude] [Sync] (+ [Demo] when quiet)
 *   - Balanced 3-tile KPI strip: Needs You | Active | Sessions
 *   - Question cards: clean preview + option count + [Review & Choose] opening
 *     Session detail (where the full prompt & vertical option list live)
 *   - Approval cards: clean preview + fixed 1-word [Allow] [Deny] + [Open]
 *   - Active / Recent session cards tapping into full Progress & Q&A detail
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
  type ComponentDef,
} from '@moumantai/app/ui'

import { resolve, deckParams, deckViewToolDescription } from './deck.resolve.ts'

function centeredKpiTile(id: string, valuePath: string, label: string): ComponentDef[] {
  return [
    column(id, [`${id}_val`, `${id}_lbl`], {
      spacing: 2,
      horizontal_alignment: 'center',
    }),
    text(`${id}_val`, pathRef(valuePath), {
      typography: 'titleLarge',
      font_weight: 'bold',
      text_align: 'center',
    }),
    text(`${id}_lbl`, label, {
      typography: 'labelMedium',
      text_align: 'center',
    }),
  ]
}

export default defineFace({
  id: 'deck',
  label: 'Sessions',
  position: 0,
  kind: 'expanded',
  params: deckParams,
  viewToolDescription: deckViewToolDescription,
  resolve,
  components: [
    scaffold('root', {
      top_bar: 'top',
      body: 'content',
      body_kind: BodyKind.LIST,
    }),
    topBar('top', 'Sessions'),

    column(
      'content',
      [
        'top_actions',
        'kpi_card',
        'question_list',
        'approval_list',
        'active_list',
        'deck_empty',
      ],
      {
        spacing: 14,
        padding: { top: 16, start: 16, end: 16, bottom: 84 },
      },
    ),

    // Top filter & action row
    row(
      'top_actions',
      ['filter_all', 'filter_dsh', 'filter_claude', 'sync_chip', 'demo_chip'],
      { spacing: 8 },
    ),
    chip('filter_all', 'All', {
      selected: pathRef('/filter/is_all'),
      action: invokeTool('view_deck', { provider: 'all' }),
    }),
    chip('filter_dsh', 'DSH', {
      selected: pathRef('/filter/is_dsh'),
      action: invokeTool('view_deck', { provider: 'dsh' }),
    }),
    chip('filter_claude', 'Claude', {
      selected: pathRef('/filter/is_claude'),
      action: invokeTool('view_deck', { provider: 'claude' }),
    }),
    chip('sync_chip', 'Sync', {
      icon: 'refresh',
      action: invokeTool('refresh_sessions'),
    }),
    chip('demo_chip', 'Demo', {
      icon: 'play_arrow',
      visible: pathRef('/show_demo_chip'),
      action: invokeTool('simulate_session'),
    }),

    // Balanced centered KPI strip
    card('kpi_card', ['kpi_row'], {
      visible: pathRef('/has_sessions'),
      emphasis: 'standard',
      tone: 'default',
    }),
    row('kpi_row', ['kpi_waiting', 'kpi_active', 'kpi_total'], {
      spacing: 12,
      horizontal_arrangement: 'spaceEvenly',
    }),
    ...centeredKpiTile('kpi_waiting', '/kpi/waiting', 'Needs You'),
    ...centeredKpiTile('kpi_active', '/kpi/active', 'Active'),
    ...centeredKpiTile('kpi_total', '/kpi/total', 'Sessions'),

    // 1. Sessions waiting on a structured Question (opens full Session detail)
    list('question_list', '/question_cards', 'question_card', {
      visible: pathRef('/has_questions'),
    }),
    card('question_card', ['q_col'], {
      emphasis: 'elevated',
      tone: 'default',
      action: invokeTool('view_session', {
        session_key: pathRef('$.session_key'),
      }),
    }),
    column('q_col', ['q_top', 'q_prompt', 'q_actions'], { spacing: 8 }),
    row('q_top', ['q_icon', 'q_title', 'q_status'], {
      spacing: 8,
      horizontal_arrangement: 'spaceBetween',
      vertical_alignment: 'center',
    }),
    icon('q_icon', pathRef('$.status_icon'), {
      size: 18,
      color: pathRef('$.status_color'),
    }),
    text('q_title', pathRef('$.title_line'), {
      typography: 'titleSmall',
      font_weight: 'bold',
      text_align: 'start',
      weight: 1,
    }),
    text('q_status', pathRef('$.status_label'), {
      typography: 'labelSmall',
      font_weight: 'bold',
    }),
    text('q_prompt', pathRef('$.question_preview'), {
      typography: 'bodyMedium',
      text_align: 'start',
    }),
    row('q_actions', ['q_review_btn'], {
      spacing: 8,
      horizontal_arrangement: 'center',
    }),
    button('q_review_btn', pathRef('$.cta_label'), {
      icon: 'arrow_forward',
      emphasis: 'primary',
      tone: 'accent',
      action: invokeTool('view_session', {
        session_key: pathRef('$.session_key'),
      }),
    }),

    // 2. Sessions waiting on a Permission Approval (fixed 1-word verbs)
    list('approval_list', '/approval_cards', 'approval_card', {
      visible: pathRef('/has_approvals'),
    }),
    card('approval_card', ['a_col'], {
      emphasis: 'elevated',
      tone: 'default',
      action: invokeTool('view_session', {
        session_key: pathRef('$.session_key'),
      }),
    }),
    column('a_col', ['a_top', 'a_prompt', 'a_actions'], { spacing: 8 }),
    row('a_top', ['a_icon', 'a_title', 'a_status'], {
      spacing: 8,
      horizontal_arrangement: 'spaceBetween',
      vertical_alignment: 'center',
    }),
    icon('a_icon', pathRef('$.status_icon'), {
      size: 18,
      color: pathRef('$.status_color'),
    }),
    text('a_title', pathRef('$.title_line'), {
      typography: 'titleSmall',
      font_weight: 'bold',
      text_align: 'start',
      weight: 1,
    }),
    text('a_status', pathRef('$.status_label'), {
      typography: 'labelSmall',
      font_weight: 'bold',
    }),
    text('a_prompt', pathRef('$.prompt_preview'), {
      typography: 'bodyMedium',
      text_align: 'start',
    }),
    row('a_actions', ['a_allow', 'a_deny', 'a_open'], {
      spacing: 8,
      horizontal_arrangement: 'center',
    }),
    button('a_allow', 'Allow', {
      icon: 'check_circle',
      emphasis: 'primary',
      tone: 'accent',
      action: invokeTool('approve_request', {
        request_id: pathRef('$.request_id'),
      }),
    }),
    button('a_deny', 'Deny', {
      icon: 'cancel',
      emphasis: 'standard',
      tone: 'error',
      action: invokeTool('deny_request', {
        request_id: pathRef('$.request_id'),
      }),
    }),
    button('a_open', 'Open', {
      emphasis: 'quiet',
      action: invokeTool('view_session', {
        session_key: pathRef('$.session_key'),
      }),
    }),

    // 3. Active & Recent sessions (tap card -> Session detail)
    list('active_list', '/active_cards', 'active_card', {
      visible: pathRef('/has_active_cards'),
    }),
    card('active_card', ['act_col'], {
      emphasis: 'standard',
      tone: 'default',
      action: invokeTool('view_session', {
        session_key: pathRef('$.session_key'),
      }),
    }),
    column('act_col', ['act_top', 'act_progress'], { spacing: 6 }),
    row('act_top', ['act_icon', 'act_title', 'act_status'], {
      spacing: 8,
      horizontal_arrangement: 'spaceBetween',
      vertical_alignment: 'center',
    }),
    icon('act_icon', pathRef('$.status_icon'), {
      size: 18,
      color: pathRef('$.status_color'),
    }),
    text('act_title', pathRef('$.title_line'), {
      typography: 'titleSmall',
      font_weight: 'bold',
      text_align: 'start',
      weight: 1,
    }),
    text('act_status', pathRef('$.status_label'), {
      typography: 'labelSmall',
      font_weight: 'bold',
    }),
    text('act_progress', pathRef('$.progress_line'), {
      typography: 'bodySmall',
      text_align: 'start',
    }),

    // 4. Empty state
    ...emptyState('deck_empty', pathRef('/empty_message'), {
      action: { label: 'Try Demo', action: invokeTool('simulate_session') },
      visible: pathRef('/is_empty'),
    }),
  ],
})
