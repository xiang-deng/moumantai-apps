import { sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { id, timestamps } from '@moumantai/app'

export const tasks = sqliteTable('tasks', {
  ...id(),
  title: text('title').notNull(),
  priority: text('priority').notNull().default('medium'),
  due_date: text('due_date'),
  notes: text('notes'),
  completed_at: text('completed_at'),
  ...timestamps(),
})
