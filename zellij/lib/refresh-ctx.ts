/**
 * The one place this app narrows the SDK's refresh context.
 *
 * `RefreshContext` types `db` as `unknown` (the runtime passes the real
 * Drizzle handle), so every worker body would otherwise carry its own cast.
 * `settings` IS declared, and is where v1's `config` moved to. Delete this
 * module when the SDK types `db` (reported at T6.1).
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

/** `zellij_binary` from the app's settings, defaulted. */
export function zellijBinary(settings: Record<string, unknown> | undefined): string {
  const value = (settings ?? {})['zellij_binary']
  return typeof value === 'string' && value.length > 0 ? value : 'zellij'
}
