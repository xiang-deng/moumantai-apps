/**
 * Drizzle helpers shared across scoreboard upserts.
 *
 * `buildConflictUpdateColumns` — Drizzle 0.45 does not export this recipe, so
 * we inline it. Returns a `set` object for `.onConflictDoUpdate({ target, set })`
 * that copies the named columns from the EXCLUDED pseudo-table, enabling
 * multi-row upserts in one INSERT statement. Uses `sql.identifier` so column
 * names are properly quoted regardless of reserved-word conflicts.
 */

import { sql, type SQL } from 'drizzle-orm'
import { getTableColumns } from 'drizzle-orm'
import type { SQLiteTable } from 'drizzle-orm/sqlite-core'

export function buildConflictUpdateColumns<
  T extends SQLiteTable,
  Q extends keyof T['_']['columns'] & string,
>(table: T, columns: Q[]): Record<Q, SQL> {
  const cols = getTableColumns(table) as Record<string, { name: string }>
  return columns.reduce((acc, column) => {
    const colName = cols[column]!.name
    acc[column] = sql`excluded.${sql.identifier(colName)}`
    return acc
  }, {} as Record<Q, SQL>)
}
