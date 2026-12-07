/**
 * Deck face resolver (position 0 — "Sessions", v0.6 Session Skin).
 *
 * Clean scannable List -> Detail overview:
 *   - Question cards show concise preview + option count and open Session detail
 *     (never cramming long option strings into horizontal pill buttons).
 *   - Approval cards keep fixed 1-word [Allow] [Deny] + [Open].
 *   - Active / Recent cards show 1-line progress and open Session detail.
 */

import type { FaceResolve, ToolParameter } from '@moumantai/app'
import { desc, eq } from 'drizzle-orm'

import { agent_sessions, pending_interactions } from '../../schema.ts'
import {
  ellipsize,
  formatRelativeTime,
  parseOptions,
  providerLabel,
  riskColor,
  riskIcon,
  sessionStatusColor,
  sessionStatusGlyph,
  sessionStatusIcon,
  sessionStatusLabel,
  sessionStatusRank,
} from '../../lib/risk.ts'

export interface DeckParams {
  provider?: string
}

export const deckParams: Record<string, ToolParameter> = {
  provider: {
    type: 'string',
    description: "Optional filter ('all' | 'dsh' | 'claude'). Defaults to 'all'.",
  },
}

export const deckViewToolDescription =
  'Show all DSH and Claude Code coding sessions with live progress and quick access to pending questions or approvals.'

export interface WaitingQuestionCard {
  session_key: string
  interaction_id: string
  title_line: string
  status_label: string
  status_icon: string
  status_color: string
  question_preview: string
  cta_label: string
}

export interface WaitingApprovalCard {
  session_key: string
  request_id: string
  title_line: string
  status_label: string
  status_icon: string
  status_color: string
  prompt_preview: string
}

export interface ActiveSessionCard {
  session_key: string
  title_line: string
  status_label: string
  status_icon: string
  status_color: string
  progress_line: string
  age_label: string
}

export interface CompactOtherSession {
  session_key: string
  headline: string
  supporting: string
  trailing: string
  leading_icon: string
}

export const resolve: FaceResolve = ({ db, params }) => {
  const rawFilter = (params as DeckParams)?.provider
  const filter: 'all' | 'dsh' | 'claude' =
    rawFilter === 'dsh' || rawFilter === 'claude' ? rawFilter : 'all'

  const nowMs = Date.now()
  const pendingRows = db
    .select()
    .from(pending_interactions)
    .where(eq(pending_interactions.status, 'pending'))
    .orderBy(desc(pending_interactions.createdAt))
    .all()

  const pendingBySession = new Map<string, (typeof pendingRows)[number]>()
  for (const p of pendingRows) {
    const prev = pendingBySession.get(p.session_key)
    if (!prev || (prev.kind !== 'question' && p.kind === 'question')) {
      pendingBySession.set(p.session_key, p)
    }
  }

  const allSessions = db
    .select()
    .from(agent_sessions)
    .orderBy(desc(agent_sessions.last_activity_at))
    .all()

  const filteredSessions = allSessions
    .filter((s) => filter === 'all' || s.provider === filter)
    .sort((a, b) => {
      const pa = pendingBySession.get(a.session_key)
      const pb = pendingBySession.get(b.session_key)
      const rankA = pa ? (pa.kind === 'question' ? 0 : 1) : sessionStatusRank(a.status)
      const rankB = pb ? (pb.kind === 'question' ? 0 : 1) : sessionStatusRank(b.status)
      if (rankA !== rankB) return rankA - rankB
      return b.last_activity_at.localeCompare(a.last_activity_at)
    })

  const waitingCount = pendingBySession.size
  const activeCount = allSessions.filter(
    (s) => s.status === 'running' || pendingBySession.has(s.session_key),
  ).length

  const question_cards: WaitingQuestionCard[] = []
  const approval_cards: WaitingApprovalCard[] = []
  const active_cards: ActiveSessionCard[] = []

  for (const s of filteredSessions.slice(0, 15)) {
    const pending = pendingBySession.get(s.session_key)
    const src = providerLabel(s.provider)
    const titleLine = ellipsize(`${s.repo_name} · ${src}`, 34)

    if (pending && pending.kind === 'question') {
      const opts = parseOptions(pending.options_json)
      const optBadge = opts.length > 0 ? `${opts.length} choices` : 'Question'
      question_cards.push({
        session_key: s.session_key,
        interaction_id: pending.id,
        title_line: titleLine,
        status_label: optBadge,
        status_icon: 'chat',
        status_color: 'primary',
        question_preview: ellipsize(pending.prompt, 120),
        cta_label: opts.length > 0 ? 'Review & Choose' : 'Review & Answer',
      })
    } else if (pending) {
      approval_cards.push({
        session_key: s.session_key,
        request_id: pending.id,
        title_line: titleLine,
        status_label: pending.risk_level === 'high' ? 'HIGH · Approval' : 'Approval',
        status_icon: riskIcon(pending.risk_level),
        status_color: riskColor(pending.risk_level),
        prompt_preview: ellipsize(pending.prompt, 96),
      })
    } else {
      const progress = ellipsize(
        s.last_assistant_note || s.summary || 'Ready for follow-up',
        96,
      )
      active_cards.push({
        session_key: s.session_key,
        title_line: titleLine,
        status_label: sessionStatusLabel(s.status),
        status_icon: sessionStatusIcon(s.status),
        status_color: sessionStatusColor(s.status),
        progress_line: progress,
        age_label: formatRelativeTime(s.last_activity_at, nowMs),
      })
    }
  }

  // Compact hero: highest-priority session
  const topSession = filteredSessions[0] ?? allSessions[0]
  const topPending = topSession ? pendingBySession.get(topSession.session_key) : undefined
  const topOpts = topPending?.kind === 'question' ? parseOptions(topPending.options_json) : []

  const hasAny = Boolean(topSession)
  const hasQuestion = Boolean(topPending && topPending.kind === 'question')
  const hasApproval = Boolean(topPending && topPending.kind !== 'question')
  const hasIdleHero = hasAny && !hasQuestion && !hasApproval

  const heroHeaderLeft = topSession ? ellipsize(topSession.repo_name, 16) : ''
  const heroHeaderRight = hasQuestion
    ? topOpts.length > 0
      ? `${topOpts.length} opts`
      : 'Question'
    : hasApproval
      ? 'Approval'
      : topSession
        ? sessionStatusLabel(topSession.status)
        : ''
  const heroLine = topPending
    ? ellipsize(topPending.prompt, 52)
    : topSession
      ? ellipsize(topSession.last_assistant_note || topSession.summary || 'Ready', 52)
      : ''

  const sessions_other_compact: CompactOtherSession[] = filteredSessions.slice(1, 3).map((s) => {
    const p = pendingBySession.get(s.session_key)
    const effectiveStatus = p
      ? p.kind === 'question'
        ? 'waiting_question'
        : 'waiting_approval'
      : s.status
    return {
      session_key: s.session_key,
      headline: ellipsize(`${sessionStatusGlyph(effectiveStatus)} ${s.repo_name}`, 18),
      supporting: ellipsize(
        p ? p.prompt : s.summary || sessionStatusLabel(s.status),
        32,
      ),
      trailing: providerLabel(s.provider),
      leading_icon: p
        ? p.kind === 'question'
          ? 'chat'
          : riskIcon(p.risk_level)
        : sessionStatusIcon(s.status),
    }
  })

  const hasSessions = filteredSessions.length > 0
  const isEmpty = !hasSessions

  return {
    filter: {
      is_all: filter === 'all',
      is_dsh: filter === 'dsh',
      is_claude: filter === 'claude',
    },
    kpi: {
      waiting: String(waitingCount),
      active: String(activeCount),
      total: String(allSessions.length),
    },
    hero: {
      has_any: hasAny,
      has_question: hasQuestion,
      has_approval: hasApproval,
      has_idle_session: hasIdleHero,
      interaction_id: topPending?.id ?? '',
      session_key: topSession?.session_key ?? '',
      icon: hasQuestion
        ? 'chat'
        : hasApproval
          ? riskIcon(topPending!.risk_level)
          : topSession
            ? sessionStatusIcon(topSession.status)
            : 'info',
      icon_color: hasQuestion
        ? 'primary'
        : hasApproval
          ? riskColor(topPending!.risk_level)
          : topSession
            ? sessionStatusColor(topSession.status)
            : 'onSurfaceVariant',
      header_left: heroHeaderLeft,
      header_right: heroHeaderRight,
      line: heroLine,
    },
    has_sessions: hasSessions,
    is_empty: isEmpty,
    show_demo_chip: allSessions.length === 0 || waitingCount === 0,
    empty_message:
      filter === 'all'
        ? 'No live DSH or Claude sessions yet. Tap Demo to preview.'
        : `No ${providerLabel(filter)} sessions yet.`,
    has_questions: question_cards.length > 0,
    question_cards,
    has_approvals: approval_cards.length > 0,
    approval_cards,
    has_active_cards: active_cards.length > 0,
    active_cards,
    has_other_compact: sessions_other_compact.length > 0,
    sessions_other_compact,
  }
}
