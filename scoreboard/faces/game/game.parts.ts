/**
 * Shared body components for the Game face.
 *
 *   `gameBody()` — expanded. Status row → hero card (away | vs | home) →
 *   venue → last-play → team stats → empty state.
 *
 *   `gameCompactHero()` — compact glance: vertical away / status / home,
 *   no logos or records. Wrap in `hero(...)` + `body_kind: CANVAS`.
 */

import {
  text, image, column, row, card, list, chip,
  statusBadge, kpi, pathRef,
} from '@moumantai/app/ui'
import type { ComponentDef } from '@moumantai/app/ui'

export function gameBody(): ComponentDef[] {
  return [
    // -------- Status header (pill + label + staleness) --------
    row('status_row', ['status_pill', 'status_label', 'status_staleness'], {
      spacing: 8,
      vertical_alignment: 'center',
    }),
    chip('status_pill', pathRef('/status_pill')),
    text('status_label', pathRef('/status_label'), {
      typography: 'titleMedium',
      weight: 1,
    }),
    chip('status_staleness', pathRef('/staleness/label'), {
      visible: pathRef('/staleness/shown'),
    }),

    // -------- Hero row: away | center | home --------
    card('hero_card', ['hero_row'], { emphasis: 'elevated' }),
    row('hero_row', ['hero_away', 'hero_center', 'hero_home'], {
      spacing: 8,
      vertical_alignment: 'center',
      padding: 16,
    }),

    // Away side
    column('hero_away', ['hero_away_logo', 'hero_away_score', 'hero_away_abbr', 'hero_away_record'], {
      spacing: 4,
      horizontal_alignment: 'center',
      weight: 1,
    }),
    image('hero_away_logo', pathRef('/away/logo'), { width: 56, height: 56, fit: 'contain' }),
    text('hero_away_score', pathRef('/away/score_display'), { typography: 'displayMedium' }),
    text('hero_away_abbr', pathRef('/away/abbr'), { typography: 'titleMedium' }),
    text('hero_away_record', pathRef('/away/record'), { typography: 'labelSmall' }),

    // Center divider ("@" / "vs") + league + (soccer) round/stage
    column('hero_center', ['hero_vs', 'hero_league', 'hero_round'], {
      spacing: 4,
      horizontal_alignment: 'center',
    }),
    text('hero_vs', '@', { typography: 'titleLarge' }),
    text('hero_league', pathRef('/league_label'), { typography: 'labelSmall' }),
    text('hero_round', pathRef('/round'), {
      typography: 'labelSmall',
      visible: pathRef('/round_shown'),
    }),

    // Home side (mirror)
    column('hero_home', ['hero_home_logo', 'hero_home_score', 'hero_home_abbr', 'hero_home_record'], {
      spacing: 4,
      horizontal_alignment: 'center',
      weight: 1,
    }),
    image('hero_home_logo', pathRef('/home/logo'), { width: 56, height: 56, fit: 'contain' }),
    text('hero_home_score', pathRef('/home/score_display'), { typography: 'displayMedium' }),
    text('hero_home_abbr', pathRef('/home/abbr'), { typography: 'titleMedium' }),
    text('hero_home_record', pathRef('/home/record'), { typography: 'labelSmall' }),

    // -------- Venue --------
    text('venue_text', pathRef('/venue'), {
      typography: 'labelMedium',
      visible: pathRef('/venue_shown'),
    }),

    // -------- Last play --------
    card('last_play_card', ['last_play_inner'], {
      visible: pathRef('/last_play_shown'),
    }),
    column('last_play_inner', ['last_play_label', 'last_play_text'], {
      spacing: 4,
      padding: 12,
    }),
    text('last_play_label', 'Last play', { typography: 'labelMedium' }),
    text('last_play_text', pathRef('/last_play'), { typography: 'bodyMedium' }),

    // -------- Team stats list --------
    column('stats_section', ['stats_title', 'stats_list'], {
      spacing: 8,
      visible: pathRef('/stats/has'),
    }),
    text('stats_title', 'Team stats', { typography: 'titleSmall' }),
    list('stats_list', '/stats/rows', 'stat_row'),
    row('stat_row', ['stat_away', 'stat_label', 'stat_home'], {
      spacing: 8,
      vertical_alignment: 'center',
      padding: { vertical: 4 },
    }),
    text('stat_away', pathRef('$.away'), { typography: 'bodyMedium', text_align: 'start', weight: 1 }),
    text('stat_label', pathRef('$.label'), { typography: 'labelMedium', text_align: 'center', weight: 2 }),
    text('stat_home', pathRef('$.home'), { typography: 'bodyMedium', text_align: 'end', weight: 1 }),

    // -------- Empty state --------
    text('empty_msg', pathRef('/empty/message'), {
      typography: 'bodyMedium',
      visible: pathRef('/empty/shown'),
    }),
  ]
}

/**
 * Compact glance hero for the game face. Vertical away / status / home
 * layout — no logos or records (watch safe area only fits abbr + score +
 * status). Returns `{ root, children }` so the caller can pass `root` to
 * `hero(...)` (which takes a single `ComponentDef`).
 */
export function gameCompactHero(): { root: ComponentDef; children: ComponentDef[] } {
  const root = column('glance_col', [
    'glance_away',
    'glance_status_pill',
    'glance_status_label',
    'glance_home',
    'glance_empty',
  ], { spacing: 6, horizontal_alignment: 'center' })

  const children: ComponentDef[] = [
    ...kpi('glance_away', pathRef('/away/score_display'), pathRef('/away/abbr'), {
      valueTypography: 'displaySmall',
      labelTypography: 'titleSmall',
    }),
    ...statusBadge('glance_status_pill', pathRef('/status_pill')),
    text('glance_status_label', pathRef('/status_label'), { typography: 'labelMedium' }),
    ...kpi('glance_home', pathRef('/home/score_display'), pathRef('/home/abbr'), {
      valueTypography: 'displaySmall',
      labelTypography: 'titleSmall',
    }),
    text('glance_empty', pathRef('/empty/message'), {
      typography: 'bodyMedium',
      visible: pathRef('/empty/shown'),
    }),
  ]

  return { root, children }
}
