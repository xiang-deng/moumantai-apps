/**
 * `alerts` face resolver — Catalyst & Move Feed (v0.4).
 *
 * Chronological feed of move-triggered catalyst alerts with verified Android
 * icons (`arrow_upward` / `arrow_downward` / `warning`) and trailing `%` move.
 */

import type { FaceResolve } from '@moumantai/app'
import { asc, desc } from 'drizzle-orm'
import { catalyst_alerts } from '../../schema.ts'
import {
  compactSymbol,
  formatCompactArrowPct,
  formatRelativeTime,
  thesisStatusIcon,
  thesisStatusLabel,
  truncateCatalyst,
} from '../../lib/format.ts'
import { stalenessChip } from '../../lib/staleness.ts'

export const alertsViewToolDescription =
  'Show the chronological Market Pulse catalyst and move alert feed, with unacknowledged alerts first.'

export interface AlertFeedRow {
  id: string
  symbol: string
  headline: string
  compact_headline: string
  compact_supporting: string
  expanded_headline: string
  expanded_meta: string
  trailing_pct: string
  leading_icon: string
  thesis_impact_label: string
  status_label: string
  is_open: boolean
}

export const resolve: FaceResolve = ({ db, staleness }) => {
  const nowMs = Date.now()
  const rows = db
    .select()
    .from(catalyst_alerts)
    .orderBy(asc(catalyst_alerts.acknowledged), desc(catalyst_alerts.triggered_at))
    .limit(30)
    .all()

  let openCount = 0
  const items: AlertFeedRow[] = rows.map((row) => {
    const isOpen = row.acknowledged === 0
    if (isOpen) openCount += 1

    const compactArrow = formatCompactArrowPct(row.change_pct)
    const impactLabel = thesisStatusLabel(row.thesis_impact)
    const age = formatRelativeTime(row.triggered_at, nowMs)
    const statusLabel = isOpen ? 'Open' : 'Acked'
    const shortHeadline = truncateCatalyst(row.headline, 54)

    return {
      id: row.id,
      symbol: row.symbol,
      headline: row.headline,
      compact_headline: `${compactSymbol(row.symbol)} ${compactArrow} · ${statusLabel}`,
      compact_supporting: truncateCatalyst(row.headline, 42),
      expanded_headline: row.headline.startsWith(`${row.symbol} `)
        ? shortHeadline
        : `${row.symbol} · ${shortHeadline}`,
      expanded_meta: `Thesis: ${impactLabel} · ${statusLabel} · ${age}`,
      trailing_pct: compactArrow,
      leading_icon: thesisStatusIcon(row.thesis_impact, row.change_pct),
      thesis_impact_label: `Thesis: ${impactLabel}`,
      status_label: statusLabel,
      is_open: isOpen,
    }
  })

  const summaryLabel =
    openCount > 0
      ? `${openCount} open · ${items.length} total`
      : items.length > 0
        ? `All caught up · ${items.length} recent`
        : 'No alerts yet'

  return {
    open_count: openCount,
    has_open: openCount > 0,
    total_count: items.length,
    summary_label: summaryLabel,
    is_empty: items.length === 0,
    has_items: items.length > 0,
    compact_items: items.slice(0, 3),
    items,
    staleness: stalenessChip(staleness, 'refresh_quotes', nowMs),
  }
}
