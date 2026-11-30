import { text, progressRing, pathRef } from '@moumantai/app/ui'
import type { ComponentDef } from '@moumantai/app/ui'

/** Shared components for the Goals face: current-goal text + today's progress ring. */
export function goalsBody(size = 160): ComponentDef[] {
  return [
    text('goal_label', 'Daily goal', { typography: 'labelMedium' }),
    text('goal_value', pathRef('/goal/display'), { typography: 'titleLarge' }),
    progressRing('today_progress', pathRef('/today_status/percent_of_goal'), 100, {
      label: pathRef('/today_status/total_display'),
      sublabel: pathRef('/today_status/subtitle'),
      size,
    }),
  ]
}
