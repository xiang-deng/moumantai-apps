import { sqliteTable, text, real } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { id, timestamps } from '@moumantai/app'

export const expenses = sqliteTable('expenses', {
  ...id(),
  amount: real('amount').notNull(),
  description: text('description').notNull(),
  category: text('category'),
  date: text('date').default(sql`(CURRENT_TIMESTAMP)`),
  ...timestamps(),
})
