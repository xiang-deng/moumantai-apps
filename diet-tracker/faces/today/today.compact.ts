import { defineFace } from 'moumantai'
import { scaffold, column, progressRing, hero, list, listItem, pathRef } from 'moumantai/ui'
import { resolve } from './today.resolve.js'

/**
 * Compact (watch): ring hero + today's meal list.
 *
 * When no goal is set, the resolver returns percent_of_goal=100 so the arc
 * renders as a full circle rather than a broken arc; the "no goal set"
 * sublabel makes the meaning clear.
 */
export default defineFace({
  id: 'today',
  label: 'Today',
  position: 0,
  kind: 'compact',
  viewToolDescription: 'Show today\'s calories ring and the list of meals logged today.',
  resolve,
  components: [
    scaffold('root', { body: 'content' }),
    column('content', ['ring_hero', 'meals_list'], { spacing: 8 }),
    ...hero('ring_hero', progressRing('goal_ring', pathRef('/day/percent_of_goal'), 100, {
      label: pathRef('/day/total_display'),
      sublabel: pathRef('/day/goal_subtitle'),
      size: 100,
    })),
    list('meals_list', '/meals', 'meal_row'),
    listItem('meal_row', pathRef('$.name'), {
      supporting: pathRef('$.calories_display'),
    }),
  ],
})
