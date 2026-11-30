/**
 * What this app's refresh workers need from the framework, in one place.
 *
 * The SDK's `RefreshContext` types `db` / `http` / `kv` as `unknown` and
 * declares neither `cacheAsset` nor `context`, while the runtime hands a
 * refresh worker `{ db, kv, http?, settings, params?, signal? }` — so the
 * asset cache and the app's LLM-visible context are NOT reachable from a
 * refresh task at all (v1's `RefreshContext` had both). This module is the
 * single narrowing point, so every worker body stays cast-free and there is
 * exactly one place to delete when the SDK type catches up.
 *
 * `cacheAsset` is therefore OPTIONAL everywhere downstream: without it the
 * app persists teams with no local logo rather than failing the tick.
 */
import type { HttpClient, RefreshContext } from '@moumantai/app'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'

/** Cache one remote asset locally and return its served path. */
export type CacheAsset = (url: string) => Promise<string>

export interface AppRefreshContext {
  db: BetterSQLite3Database
  /** Present only when the `http` capability was granted. */
  http?: HttpClient
  /** Present only when the `assets` capability is reachable from refresh. */
  cacheAsset?: CacheAsset
  /** The app's LLM-visible context record, when the framework supplies it. */
  context?: Record<string, unknown>
  /** Present iff the worker is face-bound. */
  params?: Record<string, unknown>
}

export function appRefreshContext(ctx: RefreshContext): AppRefreshContext {
  return ctx as unknown as AppRefreshContext
}
