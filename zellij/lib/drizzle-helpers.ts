/**
 * Drizzle 0.45 does not export `buildConflictUpdateColumns`, so we inline
 * the recipe. Enables one multi-row INSERT … ON CONFLICT per tick instead
 * of N individual upserts.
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
