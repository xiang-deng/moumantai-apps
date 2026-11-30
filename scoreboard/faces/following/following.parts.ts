/**
 * Shared body components for the Following face.
 *
 *   `followingBody()` — expanded: card with logo + record + league chip.
 *   `followingCompactBody()` — compact: `listItem` (name + league label),
 *     simpler than a 3-column row at watch/IoT typography scale.
 */

import {
  text, image, column, row, card, list, listItem, chip,
  emptyState, pathRef, invokeTool,
} from '@moumantai/app/ui'
import type { ComponentDef } from '@moumantai/app/ui'

export function followingBody(): ComponentDef[] {
  return [
    text('header_title', pathRef('/title'), { typography: 'headlineMedium' }),

    text('empty_msg', pathRef('/empty/message'), {
      typography: 'bodyMedium',
      visible: pathRef('/empty/shown'),
    }),

    list('teams_list', '/teams', 'team_card'),

    card('team_card', ['team_card_row'], {
      action: invokeTool('view_scoreboard', { league: pathRef('$.league') }),
    }),
    row('team_card_row', ['team_logo', 'team_info', 'team_league_chip'], {
      spacing: 12,
      vertical_alignment: 'center',
    }),
    image('team_logo', pathRef('$.logo'), { width: 40, height: 40, fit: 'contain' }),
    column('team_info', ['team_name', 'team_record'], { spacing: 2, weight: 1 }),
    text('team_name', pathRef('$.name'), { typography: 'titleMedium' }),
    text('team_record', pathRef('$.record'), { typography: 'labelSmall' }),
    chip('team_league_chip', pathRef('$.league_label')),
  ]
}

export function followingCompactBody(): ComponentDef[] {
  return [
    list('teams_list', '/teams', 'team_row'),
    listItem('team_row', pathRef('$.name'), {
      supporting: pathRef('$.league_label'),
      action: invokeTool('view_scoreboard', { league: pathRef('$.league') }),
    }),
    ...emptyState('empty_state', pathRef('/empty/message'), {
      visible: pathRef('/empty/shown'),
    }),
  ]
}
