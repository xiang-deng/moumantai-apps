/** Canonical priority taxonomy shared by all todo resolvers. */

export type Priority = 'low' | 'medium' | 'high'

export const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 }

/** Material icon used on watch rows where a chip is too heavy. */
export const PRIORITY_ICON: Record<Priority, string> = {
  high: 'priority_high',
  medium: 'drag_handle',
  low: 'expand_more',
}

/** Long-form label for inbox supporting text and ARIA. */
export const PRIORITY_LABEL: Record<Priority, string> = {
  high: 'High priority',
  medium: 'Normal',
  low: 'Low',
}

/** Compact label for the trailing chip on phone rows. */
export const PRIORITY_CHIP_LABEL: Record<Priority, string> = {
  high: 'High',
  medium: 'Med',
  low: 'Low',
}

export function rankPriority(p: string): number {
  return PRIORITY_RANK[(p as Priority)] ?? 1
}

export function isPriority(p: unknown): p is Priority {
  return p === 'low' || p === 'medium' || p === 'high'
}

/**
 * Display fields baked into each task row by resolvers. `show_priority_chip`
 * is false for `low` to keep quiet tasks quiet; `priority_is_high` selects
 * the chip's filled variant for high-priority tasks.
 */
export type PriorityRowFields = {
  priority_icon: string
  priority_label: string
  priority_chip_label: string
  priority_is_high: boolean
  show_priority_chip: boolean
}

export function priorityRowFields(p: string): PriorityRowFields {
  const k: Priority = isPriority(p) ? p : 'medium'
  return {
    priority_icon: PRIORITY_ICON[k],
    priority_label: PRIORITY_LABEL[k],
    priority_chip_label: PRIORITY_CHIP_LABEL[k],
    priority_is_high: k === 'high',
    show_priority_chip: k !== 'low',
  }
}
