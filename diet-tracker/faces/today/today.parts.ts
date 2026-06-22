import { text, progressRing, list, listItem, card, box, pathRef } from 'moumantai/ui'
import type { ComponentDef } from 'moumantai/ui'

/**
 * Shared components for the Today face. `label`/`sublabel` render inside the ring.
 *
 * `withOverlay` (phone only): wraps the ring in a Box with two status pills
 * at topEnd — `tone: 'error'` for over-goal, `tone: 'accent'` for on-track.
 * No overlay when neither condition applies (quiet ring = nothing notable).
 */
export function todayBody(size = 180, withOverlay = false): ComponentDef[] {
  const ring = progressRing('goal_ring', pathRef('/day/percent_of_goal'), 100, {
    label: pathRef('/day/total_display'),
    sublabel: pathRef('/day/goal_subtitle'),    // "of 2000 kcal" or "no goal set"
    size,
  })
  const tail: ComponentDef[] = [
    text('meal_count_line', pathRef('/day/meal_count'), { typography: 'titleMedium' }),
    text('meal_count_label', 'meals logged today', { typography: 'labelSmall' }),
    list('meal_list', '/meals', 'meal_row'),
    listItem('meal_row', pathRef('$.name'), {
      supporting: pathRef('$.meal_type'),
      trailing_content: 'meal_row_kcal',
    }),
    text('meal_row_kcal', pathRef('$.calories_display')),
  ]
  if (!withOverlay) return [ring, ...tail]

  return [
    box('goal_box', ['goal_ring', 'status_over', 'status_on'], {
      child_alignment: ['center', 'topEnd', 'topEnd'],
    }),
    ring,
    card('status_over', ['status_over_text'], {
      tone: 'error',
      visible: pathRef('/status/show_over'),
    }),
    text('status_over_text', 'OVER GOAL', { typography: 'labelSmall' }),
    card('status_on', ['status_on_text'], {
      tone: 'accent',
      visible: pathRef('/status/show_on'),
    }),
    text('status_on_text', 'ON TRACK', { typography: 'labelSmall' }),
    ...tail,
  ]
}
