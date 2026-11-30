/**
 * Shared body components for the Scoreboard face.
 *
 *   `scoreboardBody()` — expanded (phone/tablet/web). Header + day STEPPER +
 *     league chip row + 3 conditional sections (Live/Scheduled/Final) + rich
 *     3-column game card.
 *
 *   `scoreboardCompactBody()` — compact (watch/IoT). A 2-line header (league
 *     STEPPER on top, day label + staleness below) + 3 conditional sections;
 *     no chip rows (a 6-league chip row overflows a round watch), no 3-column
 *     card. Day defaults to today and is changed via chat.
 *
 * Stepper arrows are icon-only `button`s (→ a 48dp IconButton on Wear, a
 * semantic <button> on web); a bare `icon` has no adequate tap target.
 */

import {
  text, image, column, row, card, list, chip, button,
  pathRef, invokeTool,
} from '@moumantai/app/ui'
import type { ComponentDef } from '@moumantai/app/ui'
import { LEAGUES, LEAGUE_LABEL } from '../../context.ts'

export interface ScoreboardBodyOptions {
  /**
   * Whether to render the in-body title alongside the staleness chip. The
   * compact variant (no TopBar) needs this; the expanded variant (with a
   * TopBar showing "Sports") leaves it false to avoid duplication.
   */
  inBodyTitle?: boolean
}

export function scoreboardBody(opts: ScoreboardBodyOptions = {}): ComponentDef[] {
  const showTitle = opts.inBodyTitle ?? true
  return [
    // -------- Header (title + staleness chip; title hidden when TopBar shows it) --------
    row(
      'header_row',
      showTitle ? ['header_title', 'header_staleness'] : ['header_staleness'],
      {
        horizontal_arrangement: showTitle ? 'spaceBetween' : 'end',
        vertical_alignment: 'center',
      },
    ),
    ...(showTitle
      ? [text('header_title', pathRef('/title'), { typography: 'headlineMedium' })]
      : []),
    chip('header_staleness', pathRef('/staleness/label'), {
      visible: pathRef('/staleness/shown'),
    }),

    // -------- Day stepper: ◀ [day label] ▶  + Today reset --------
    // Arrows are icon-only buttons; disabled at the window edges via can_back/forward.
    row('day_stepper_row', ['day_prev', 'day_label', 'day_next', 'day_today'], {
      spacing: 8,
      vertical_alignment: 'center',
    }),
    button('day_prev', '', {
      icon: 'chevron_left',
      emphasis: 'quiet',
      enabled: pathRef('/nav/can_back'),
      action: invokeTool('view_scoreboard', { dayOffset: pathRef('/nav/prev_offset') }),
    }),
    text('day_label', pathRef('/nav/day_label'), { typography: 'titleMedium' }),
    button('day_next', '', {
      icon: 'chevron_right',
      emphasis: 'quiet',
      enabled: pathRef('/nav/can_forward'),
      action: invokeTool('view_scoreboard', { dayOffset: pathRef('/nav/next_offset') }),
    }),
    chip('day_today', 'Today', {
      visible: pathRef('/nav/show_today_reset'),
      action: invokeTool('view_scoreboard', { dayOffset: 0 }),
    }),

    // -------- League chips --------
    row('league_chips_row', LEAGUES.map((l) => `league_chip_${l}`), {
      spacing: 8,
      vertical_alignment: 'center',
    }),
    ...LEAGUES.map((l) =>
      chip(`league_chip_${l}`, LEAGUE_LABEL[l], {
        selected: pathRef(`/league_selection/${l}`),
        action: invokeTool('view_scoreboard', { league: l }),
      }),
    ),

    // -------- Live section --------
    column('live_section', ['live_title', 'live_list'], {
      spacing: 8,
      visible: pathRef('/sections/live/has'),
    }),
    text('live_title', pathRef('/sections/live/title'), { typography: 'titleSmall' }),
    list('live_list', '/sections/live/items', 'game_card'),

    // -------- Scheduled / Later section --------
    column('later_section', ['later_title', 'later_list'], {
      spacing: 8,
      visible: pathRef('/sections/later/has'),
    }),
    text('later_title', pathRef('/sections/later/title'), { typography: 'titleSmall' }),
    list('later_list', '/sections/later/items', 'game_card'),

    // -------- Final section --------
    column('final_section', ['final_title', 'final_list'], {
      spacing: 8,
      visible: pathRef('/sections/final/has'),
    }),
    text('final_title', pathRef('/sections/final/title'), { typography: 'titleSmall' }),
    list('final_list', '/sections/final/items', 'game_card'),

    // -------- Empty state --------
    text('empty_msg', pathRef('/empty/message'), {
      typography: 'bodyMedium',
      visible: pathRef('/empty/shown'),
    }),

    // -------- Game card template (reused by every section's list) --------
    // Layout: away (weight 1) | center (intrinsic) | home (weight 1).
    // Side blocks share free space equally, framing the score column.
    card('game_card', ['game_card_row'], {
      action: invokeTool('view_game', {
        game_id: pathRef('$.id'),
        league: pathRef('/league'),
      }),
    }),
    row('game_card_row', ['card_away_block', 'card_center_block', 'card_home_block'], {
      spacing: 12,
      vertical_alignment: 'center',
    }),

    // Away side
    column('card_away_block', ['card_away_logo', 'card_away_name', 'card_away_record'], {
      spacing: 2,
      horizontal_alignment: 'center',
      weight: 1,
    }),
    image('card_away_logo', pathRef('$.away_logo'), { width: 36, height: 36, fit: 'contain' }),
    text('card_away_name', pathRef('$.away_abbr'), { typography: 'titleMedium' }),
    text('card_away_record', pathRef('$.away_record'), { typography: 'labelSmall' }),

    // Center: status + score-or-clock + (soccer) round/stage label
    column('card_center_block', ['card_score_row', 'card_status_detail', 'card_round'], {
      spacing: 4,
      horizontal_alignment: 'center',
    }),
    row('card_score_row', ['card_away_score', 'card_status_label', 'card_home_score'], {
      spacing: 8,
      vertical_alignment: 'center',
      width: 'wrap',
    }),
    text('card_away_score', pathRef('$.away_score_display'), { typography: 'titleLarge' }),
    text('card_status_label', pathRef('$.status_label'), { typography: 'labelMedium' }),
    text('card_home_score', pathRef('$.home_score_display'), { typography: 'titleLarge' }),
    text('card_status_detail', pathRef('$.status_detail'), { typography: 'labelSmall' }),
    // Round/stage (e.g. "Group F"); hidden when absent (US leagues + MLS regular season).
    text('card_round', pathRef('$.round'), {
      typography: 'labelSmall',
      visible: pathRef('$.round_shown'),
    }),

    // Home side (mirror)
    column('card_home_block', ['card_home_logo', 'card_home_name', 'card_home_record'], {
      spacing: 2,
      horizontal_alignment: 'center',
      weight: 1,
    }),
    image('card_home_logo', pathRef('$.home_logo'), { width: 36, height: 36, fit: 'contain' }),
    text('card_home_name', pathRef('$.home_abbr'), { typography: 'titleMedium' }),
    text('card_home_record', pathRef('$.home_record'), { typography: 'labelSmall' }),
  ]
}

/**
 * Compact-only body: a 2-line header column + 3 conditional sections (≤6
 * top-level children). The header's top line is a LEAGUE stepper (◀ NHL ▶) —
 * two 48dp IconButtons + label won't share one line with the day + staleness
 * on a 192dp round watch, so day + staleness go on a second line. Day defaults
 * to today and is changed via chat. Game cards are a 2-row layout (scores +
 * status); logos and records are omitted to fit the watch card width.
 */
export function scoreboardCompactBody(): ComponentDef[] {
  return [
    // -------- Header column: line 1 = league stepper, line 2 = day · staleness --------
    column('header_col', ['league_stepper_row', 'compact_meta_row'], {
      spacing: 2,
      horizontal_alignment: 'center',
    }),
    row('league_stepper_row', ['league_prev', 'header_league', 'league_next'], {
      spacing: 6,
      vertical_alignment: 'center',
      horizontal_arrangement: 'center',
    }),
    button('league_prev', '', {
      icon: 'chevron_left',
      emphasis: 'quiet',
      action: invokeTool('view_scoreboard', { league: pathRef('/nav/prev_league') }),
    }),
    text('header_league', pathRef('/league_label'), { typography: 'titleMedium' }),
    button('league_next', '', {
      icon: 'chevron_right',
      emphasis: 'quiet',
      action: invokeTool('view_scoreboard', { league: pathRef('/nav/next_league') }),
    }),
    row('compact_meta_row', ['header_day', 'header_staleness'], {
      spacing: 6,
      vertical_alignment: 'center',
      horizontal_arrangement: 'center',
    }),
    text('header_day', pathRef('/nav/day_label'), { typography: 'labelMedium' }),
    chip('header_staleness', pathRef('/staleness/label'), {
      visible: pathRef('/staleness/shown'),
    }),

    column('live_section', ['live_title', 'live_list'], {
      spacing: 6,
      visible: pathRef('/sections/live/has'),
    }),
    text('live_title', pathRef('/sections/live/title'), { typography: 'labelLarge', font_weight: 'bold' }),
    list('live_list', '/sections/live/items', 'compact_game_card'),

    column('later_section', ['later_title', 'later_list'], {
      spacing: 6,
      visible: pathRef('/sections/later/has'),
    }),
    text('later_title', pathRef('/sections/later/title'), { typography: 'labelLarge', font_weight: 'bold' }),
    list('later_list', '/sections/later/items', 'compact_game_card'),

    column('final_section', ['final_title', 'final_list'], {
      spacing: 6,
      visible: pathRef('/sections/final/has'),
    }),
    text('final_title', pathRef('/sections/final/title'), { typography: 'labelLarge', font_weight: 'bold' }),
    list('final_list', '/sections/final/items', 'compact_game_card'),

    // 2-line card: scores row on top, status label below. A single line can't
    // fit `abbr score STATUS score abbr` on a 192dp round-watch card. The
    // soccer round/stage label is omitted here — no room on a watch card.
    card('compact_game_card', ['compact_card_col'], {
      action: invokeTool('view_game', {
        game_id: pathRef('$.id'),
        league: pathRef('/league'),
      }),
    }),
    column('compact_card_col', ['compact_score_row', 'compact_status_text'], {
      spacing: 2,
      horizontal_alignment: 'center',
    }),
    row('compact_score_row', [
      'compact_card_away_abbr',
      'compact_card_away_score',
      'compact_card_home_score',
      'compact_card_home_abbr',
    ], {
      spacing: 8,
      vertical_alignment: 'center',
      horizontal_arrangement: 'center',
    }),
    text('compact_card_away_abbr', pathRef('$.away_abbr'), { typography: 'titleSmall' }),
    text('compact_card_away_score', pathRef('$.away_score_display'), { typography: 'titleMedium' }),
    text('compact_card_home_score', pathRef('$.home_score_display'), { typography: 'titleMedium' }),
    text('compact_card_home_abbr', pathRef('$.home_abbr'), { typography: 'titleSmall' }),
    text('compact_status_text', pathRef('$.status_label'),
      { typography: 'labelSmall', text_align: 'center' }),
  ]
}
