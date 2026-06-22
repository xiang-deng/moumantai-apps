import type { AppDefinition } from 'moumantai'
import { manifest } from './manifest.js'
import * as schema from './schema.js'
import addExpense from './tools/add-expense.js'
import queryExpenses from './tools/query-expenses.js'
import deleteExpense from './tools/delete-expense.js'
import expenseSummary from './tools/expense-summary.js'
import categoriesSummary from './tools/categories-summary.js'
import summaryFace from './faces/summary/summary.compact.js'
import categoriesFace from './faces/categories/categories.compact.js'
import { resolve } from 'path'
import { fileURLToPath } from 'url'

const __dirname = fileURLToPath(new URL('.', import.meta.url))

export function createSpendTrackerDef(): AppDefinition {
  return {
    manifest,
    schema,
    migrationsFolder: resolve(__dirname, 'drizzle'),
    tools: [addExpense, queryExpenses, deleteExpense, expenseSummary, categoriesSummary],
    faces: [summaryFace, categoriesFace],
    skill: 'You manage expense tracking. Users can add, view, and delete expenses. Categorize automatically when possible. Use categories_summary for "where did my money go" questions.',
  }
}
