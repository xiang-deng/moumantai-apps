/**
 * Spend Tracker — the reference CRUD mini app.
 *
 * Two faces (Summary, Categories), each registered twice: once per size class.
 * A v2 artifact is a single bundle, so a size variant is a second entry in
 * `faces` carrying the same `id` and a `kind` — not a second file the host
 * discovers on disk the way v1 did.
 */
import { defineApp } from '@moumantai/app'
import * as schema from './schema.ts'

import addExpense from './tools/add-expense.ts'
import queryExpenses from './tools/query-expenses.ts'
import deleteExpense from './tools/delete-expense.ts'
import expenseSummary from './tools/expense-summary.ts'
import categoriesSummary from './tools/categories-summary.ts'

import summaryCompact from './faces/summary/summary.compact.ts'
import summaryExpanded from './faces/summary/summary.expanded.ts'
import categoriesCompact from './faces/categories/categories.compact.ts'
import categoriesExpanded from './faces/categories/categories.expanded.ts'

export default defineApp({
  schema,
  tools: [addExpense, queryExpenses, deleteExpense, expenseSummary, categoriesSummary],
  faces: [summaryCompact, summaryExpanded, categoriesCompact, categoriesExpanded],
  skill:
    'You manage expense tracking. Users can add, view, and delete expenses. ' +
    'Categorize automatically when possible. Use categories_summary for ' +
    '"where did my money go" questions.',
})
