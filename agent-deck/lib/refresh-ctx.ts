/**
 * Narrow RefreshContext to a typed Drizzle handle + settings bag.
 */

import type { RefreshContext } from '@moumantai/app'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'

export interface AppRefreshContext {
  db: BetterSQLite3Database
  settings?: Record<string, unknown>
  params?: Record<string, unknown>
}

export function appRefreshContext(ctx: RefreshContext): AppRefreshContext {
  return ctx as unknown as AppRefreshContext
}
