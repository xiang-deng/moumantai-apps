/**
 * Agent Deck Drizzle schema (v0.6 — lightweight 2-face Session Skin).
 *
 * Two focused tables:
 *   - `agent_sessions`: live & recent DSH-native and Claude Code sessions
 *     (progress steps, Q&A turns, latest note, status).
 *   - `pending_interactions`: unified structured Questions (`AskUserQuestion` /
 *     DSH `ask_user_question`) and Approvals (`PermissionRequest` / DSH
 *     `ctx.approval`) with 1-tap option choices.
 *
 * Generate migrations: `mise exec -- npx moumantai app migrate-gen apps/agent-deck`
 */

import { sqliteTable, text, index } from 'drizzle-orm/sqlite-core'
import { id, timestamps } from '@moumantai/app'

export const agent_sessions = sqliteTable('agent_sessions', {
  ...id(),
  session_key: text('session_key').notNull().unique(),
  provider: text('provider').notNull(), // 'dsh' | 'claude'
  repo_name: text('repo_name').notNull(),
  cwd: text('cwd').notNull().default(''),
  branch: text('branch').notNull().default(''),
  status: text('status').notNull().default('idle'), // 'waiting_question' | 'waiting_approval' | 'running' | 'done' | 'failed' | 'idle'
  summary: text('summary').notNull().default(''),
  last_tool: text('last_tool').notNull().default(''),
  last_activity_at: text('last_activity_at').notNull(),
  recent_steps_json: text('recent_steps_json'), // JSON array of up to 6 { tool, detail, status }
  turns_json: text('turns_json'), // JSON array of up to 6 { role: 'user' | 'agent', text, at }
  last_assistant_note: text('last_assistant_note'),
  ...timestamps(),
}, (t) => [
  index('agent_sessions_status_idx').on(t.status),
  index('agent_sessions_activity_idx').on(t.last_activity_at),
])

export const pending_interactions = sqliteTable('pending_interactions', {
  ...id(),
  interaction_key: text('interaction_key').notNull().unique(),
  session_key: text('session_key').notNull(),
  provider: text('provider').notNull(), // 'dsh' | 'claude'
  repo_name: text('repo_name').notNull(),
  kind: text('kind').notNull().default('approval'), // 'question' | 'approval'
  title: text('title').notNull().default('Action'),
  prompt: text('prompt').notNull(),
  options_json: text('options_json'), // JSON array of up to 4 { label, description? }
  call_id: text('call_id'),
  question_id: text('question_id'),
  tool_name: text('tool_name').notNull().default(''),
  risk_level: text('risk_level').notNull().default('medium'), // 'low' | 'medium' | 'high'
  status: text('status').notNull().default('pending'), // 'pending' | 'answered' | 'approved' | 'denied' | 'expired'
  response_text: text('response_text').notNull().default(''),
  ipc_file: text('ipc_file'),
  decided_at: text('decided_at'),
  ...timestamps(),
}, (t) => [
  index('pending_interactions_status_idx').on(t.status),
  index('pending_interactions_session_idx').on(t.session_key),
])
