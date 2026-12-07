/**
 * Session face resolver (position 1 — "Session", v0.6 Session Skin).
 *
 * Designed for real-world coding agent messages & long structured options:
 *   1. Full readable question prompt (up to 800 chars) + vertical stacked
 *      option items (each with full label + full description, up to 6 options).
 *   2. Active Approval card with full readable command/reason + [Allow] [Deny].
 *   3. Compact Progress strip (recent tool steps).
 *   4. Full readable Q&A Conversation feed (up to 600 chars per turn).
 */

import type { FaceResolve, ToolParameter } from '@moumantai/app'
import { desc, eq } from 'drizzle-orm'

import { agent_sessions, pending_interactions } from '../../schema.ts'
import {
  ellipsize,
  formatRelativeTime,
  parseOptions,
  parseRecentSteps,
  parseTurns,
  providerLabel,
  riskColor,
  riskIcon,
  riskShortBadge,
  sessionStatusColor,
  sessionStatusIcon,
  sessionStatusLabel,
  sessionStatusRank,
} from '../../lib/risk.ts'

export interface SessionParams {
  session_key?: string
}

export const sessionParams: Record<string, ToolParameter> = {
  session_key: {
    type: 'string',
    description:
      'Optional session key (e.g. "dsh:abc" or "claude:abc"). Omit to show the top active session.',
  },
}

export const sessionViewToolDescription =
  'Open the Session detail view — read full agent messages, select from vertical structured question options, approve actions, inspect progress, and send follow-ups.'

export interface QuestionOptionItem {
  interaction_id: string
  headline: string
  supporting: string
  compact_headline: string
  compact_supporting: string
  value: string
  has_description: boolean
}

export interface StepItem {
  line: string
  icon: string
  icon_color: string
}

export interface TurnFeedItem {
  role: 'user' | 'agent'
  speaker: string
  text: string
  age: string
  icon: string
  icon_color: string
}

function emptySessionPayload(message: string) {
  return {
    has_session: false,
    is_not_waiting: false,
    is_empty: true,
    empty_message: message,
    session: {
      session_key: '',
      title_line: 'Session',
      compact_title: '',
      status_label: '',
      status_icon: 'info',
      status_color: 'onSurfaceVariant',
      latest_note: '',
      subtitle: '',
    },
    question: {
      has: false,
      id: '',
      header: 'Question',
      prompt: '',
      compact_prompt: '',
      has_options: false,
      is_freeform: false,
      options: [] as QuestionOptionItem[],
    },
    approval: {
      has: false,
      id: '',
      line: '',
      compact_line: '',
      risk_icon: 'warning',
      risk_color: 'tertiary',
    },
    has_steps: false,
    steps: [] as StepItem[],
    has_turns: false,
    turns: [] as TurnFeedItem[],
  }
}

export const resolve: FaceResolve = ({ db, params }) => {
  const view = params as SessionParams
  const requestedKey = typeof view.session_key === 'string' ? view.session_key.trim() : ''

  let session = requestedKey
    ? db
        .select()
        .from(agent_sessions)
        .where(eq(agent_sessions.session_key, requestedKey))
        .get()
    : undefined

  if (!session && !requestedKey) {
    const all = db
      .select()
      .from(agent_sessions)
      .orderBy(desc(agent_sessions.last_activity_at))
      .all()
      .sort((a, b) => {
        const rank = sessionStatusRank(a.status) - sessionStatusRank(b.status)
        if (rank !== 0) return rank
        return b.last_activity_at.localeCompare(a.last_activity_at)
      })
    session = all[0]
  }

  if (!session) {
    return emptySessionPayload(
      requestedKey
        ? `Session "${requestedKey}" is no longer tracked.`
        : 'No active session yet. Tap Demo on Sessions to preview.',
    )
  }

  const nowMs = Date.now()
  const interactions = db
    .select()
    .from(pending_interactions)
    .where(eq(pending_interactions.session_key, session.session_key))
    .orderBy(desc(pending_interactions.createdAt))
    .all()

  const pendingQ = interactions.find((i) => i.status === 'pending' && i.kind === 'question')
  const pendingA = !pendingQ
    ? interactions.find((i) => i.status === 'pending' && i.kind === 'approval')
    : undefined

  const rawOpts = pendingQ ? parseOptions(pendingQ.options_json) : []
  const options: QuestionOptionItem[] = rawOpts.map((opt, idx) => ({
    interaction_id: pendingQ!.id,
    headline: `${idx + 1}. ${opt.label}`,
    supporting: opt.description ?? '',
    compact_headline: ellipsize(`${idx + 1}. ${opt.label}`, 64),
    compact_supporting: opt.description ? ellipsize(opt.description, 64) : '',
    value: opt.label,
    has_description: Boolean(opt.description && opt.description.trim().length > 0),
  }))

  // Recent tool progress steps (up to 4 rows)
  const rawSteps = parseRecentSteps(session.recent_steps_json).slice(-4)
  const steps: StepItem[] = rawSteps.map((st) => ({
    line: ellipsize(`${st.tool} · ${st.detail}`, 88),
    icon: st.status === 'error' ? 'error' : st.status === 'running' ? 'play_arrow' : 'check_circle',
    icon_color:
      st.status === 'error'
        ? 'error'
        : st.status === 'running'
          ? 'primary'
          : 'secondary',
  }))

  // Full readable Q&A conversation turns (up to 4 most recent turns)
  const parsedTurns = parseTurns(session.turns_json).slice(-4)
  const turns: TurnFeedItem[] = parsedTurns.map((t) => ({
    role: t.role,
    speaker: t.role === 'user' ? 'You' : providerLabel(session.provider),
    text: ellipsize(t.text, 600),
    age: t.at ? formatRelativeTime(t.at, nowMs) : '',
    icon: t.role === 'user' ? 'chat' : 'info',
    icon_color: t.role === 'user' ? 'primary' : 'onSurfaceVariant',
  }))

  if (turns.length === 0 && (session.last_assistant_note || session.summary)) {
    turns.push({
      role: 'agent',
      speaker: providerLabel(session.provider),
      text: ellipsize(session.last_assistant_note || session.summary, 600),
      age: formatRelativeTime(session.last_activity_at, nowMs),
      icon: 'info',
      icon_color: 'onSurfaceVariant',
    })
  }

  const src = providerLabel(session.provider)
  const titleLine = ellipsize(`${session.repo_name} · ${src}`, 40)
  const subtitle = session.branch
    ? ellipsize(`${session.branch} · ${formatRelativeTime(session.last_activity_at, nowMs) || 'now'}`, 48)
    : ellipsize(session.last_tool ? `Last: ${session.last_tool}` : 'Active session', 48)

  const latestNote = ellipsize(
    session.last_assistant_note || session.summary || 'Ready for follow-up',
    100,
  )

  const effectiveStatus = pendingQ
    ? 'waiting_question'
    : pendingA
      ? 'waiting_approval'
      : session.status

  return {
    has_session: true,
    is_not_waiting: !pendingQ && !pendingA,
    is_empty: false,
    empty_message: '',
    session: {
      session_key: session.session_key,
      title_line: titleLine,
      compact_title: ellipsize(session.repo_name, 16),
      status_label: sessionStatusLabel(effectiveStatus),
      status_icon: sessionStatusIcon(effectiveStatus),
      status_color: sessionStatusColor(effectiveStatus),
      latest_note: latestNote,
      subtitle,
    },
    question: {
      has: Boolean(pendingQ),
      id: pendingQ?.id ?? '',
      header: pendingQ?.title ? `Question · ${pendingQ.title}` : 'Question',
      prompt: ellipsize(pendingQ?.prompt ?? '', 800),
      compact_prompt: ellipsize(pendingQ?.prompt ?? '', 140),
      has_options: Boolean(pendingQ && options.length > 0),
      is_freeform: Boolean(pendingQ && options.length === 0),
      options,
    },
    approval: {
      has: Boolean(pendingA),
      id: pendingA?.id ?? '',
      line: pendingA
        ? ellipsize(`${riskShortBadge(pendingA.risk_level)} · ${pendingA.prompt}`, 300)
        : '',
      compact_line: pendingA ? ellipsize(pendingA.prompt, 84) : '',
      risk_icon: pendingA ? riskIcon(pendingA.risk_level) : 'warning',
      risk_color: pendingA ? riskColor(pendingA.risk_level) : 'tertiary',
    },
    has_steps: steps.length > 0,
    steps,
    has_turns: turns.length > 0,
    turns,
  }
}
