import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { id, timestamps } from '@moumantai/app'

/** One row per logged meal. See design.md for the column justification. */
export const meals = sqliteTable('meals', {
  ...id(),
  name: text('name').notNull(),
  calories: integer('calories').notNull(),
  meal_type: text('meal_type').notNull(), // 'breakfast' | 'lunch' | 'dinner' | 'snack'
  eaten_at: text('eaten_at').default(sql`(CURRENT_TIMESTAMP)`),
  ...timestamps(),
})

/** One row per goal change. Edits append; the most-recent row is "the" goal. */
export const goals = sqliteTable('goals', {
  ...id(),
  calories_per_day: integer('calories_per_day').notNull(),
  ...timestamps(),
})
