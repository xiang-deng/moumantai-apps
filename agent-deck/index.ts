/**
 * Agent Deck (v0.6) — Clean 2-Face Session Skin for DSH & Claude Code.
 *
 * Lightweight multi-device session viewer & remote controller for Phone, Watch,
 * and Rokid Glasses:
 *   - First-class DSH-native bridge via `@moumantai/dsh-companion` (live coding
 *     sessions, progress, `ask_user_question`, `ctx.approval`, follow-up, cancel)
 *   - Claude Code adapter via `scripts/claude-hook.mjs` (`PreToolUse:AskUserQuestion`,
 *     `PermissionRequest`, `Stop`, `Notification`) + passive JSONL transcript tailing
 *     + `claude -p --resume`
 *
 * Registers:
 *   - 2 faces × 2 size variants (compact + expanded = 4): `deck` ("Sessions"), `session` ("Session")
 *   - 8 focused tools: `list_sessions`, `refresh_sessions`, `answer_question`,
 *     `approve_request`, `deny_request`, `send_prompt`, `stop_session`, `simulate_session`
 *   - 1 adaptive background refresh task: `refresh_sessions` (2s active / 15s idle)
 */

import { defineApp } from '@moumantai/app'

import { config } from './config.ts'
import * as schema from './schema.ts'

import refreshSessionsTask from './refresh-tasks/refresh-sessions.ts'

import listSessions from './tools/list-sessions.ts'
import refreshSessionsTool from './tools/refresh-sessions.ts'
import answerQuestion from './tools/answer-question.ts'
import approveRequest from './tools/approve-request.ts'
import denyRequest from './tools/deny-request.ts'
import sendPrompt from './tools/send-prompt.ts'
import stopSession from './tools/stop-session.ts'
import simulateSession from './tools/simulate-session.ts'

import deckCompact from './faces/deck/deck.compact.ts'
import deckExpanded from './faces/deck/deck.expanded.ts'
import sessionCompact from './faces/session/session.compact.ts'
import sessionExpanded from './faces/session/session.expanded.ts'

export default defineApp({
  schema,
  settings: config,
  refreshTasks: [refreshSessionsTask],
  tools: [
    listSessions,
    refreshSessionsTool,
    answerQuestion,
    approveRequest,
    denyRequest,
    sendPrompt,
    stopSession,
    simulateSession,
  ],
  faces: [
    deckCompact,
    deckExpanded,
    sessionCompact,
    sessionExpanded,
  ],
  skill:
    'You are Agent Deck, a clean multi-device session viewer and remote controller for DSH and Claude Code sessions on Phone, Watch, and Rokid Glasses.\n' +
    '- Monitor live sessions, recent tool progress, Q&A turns, and pending questions or approvals via `list_sessions` and `refresh_sessions`.\n' +
    '- Answer structured multiple-choice questions (`ask_user_question` / `AskUserQuestion`) via `answer_question({ interaction_id, answer })`.\n' +
    '- Approve or deny permission requests via `approve_request` / `deny_request`. NEVER auto-approve `high` risk actions (`git push`, `rm`, `sudo`, `.env`, destructive SQL) without explicit user confirmation.\n' +
    '- Send follow-up instructions via `send_prompt({ session_key, prompt })` or interrupt active runs via `stop_session({ session_key })`.\n' +
    '- Use `view_deck` or `view_session({ session_key })` to switch views, and `simulate_session` for instant demo rehearsals.',
})
