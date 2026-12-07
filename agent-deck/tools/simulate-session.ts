import crypto from 'node:crypto'
import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { and, eq } from 'drizzle-orm'

import { agent_sessions, pending_interactions } from '../schema.ts'
import type { ConversationTurn, QuestionOption, SessionStep } from '../lib/risk.ts'

export default defineTool({
  name: 'simulate_session',
  description:
    'Seed or reset 2 realistic demo sessions — a DSH session asking a multi-sentence architecture question with long detailed options, and a Claude Code session waiting on a test approval.',
  invocation: { model: true, ui: 'direct' },
  input: z.object({
    repo_name: z.string().trim().optional().describe('Repository name (default "moumantai")'),
  }),
  execute: async (ctx, args) => {
    const repo = args.repo_name || 'moumantai'
    const nowMs = Date.now()
    const nowIso = new Date(nowMs).toISOString()
    const earlierIso = new Date(nowMs - 90_000).toISOString()
    const olderIso = new Date(nowMs - 180_000).toISOString()

    // ── Demo Session 1: DSH session with realistic long question & long option labels ──
    const dshKey = 'sim:dsh-sync'
    const dshSteps: SessionStep[] = [
      { tool: 'read_file', detail: 'packages/runtime/src/store.ts', status: 'done' },
      { tool: 'edit_file', detail: 'apps/agent-deck/schema.ts', status: 'done' },
      { tool: 'ask_user_question', detail: 'Session persistence strategy', status: 'running' },
    ]
    const dshTurns: ConversationTurn[] = [
      {
        role: 'user',
        text: 'Add offline-first session caching so Glasses and Watch stay instant even when Wi-Fi drops between rooms.',
        at: earlierIso,
      },
      {
        role: 'agent',
        text: 'I finished auditing the runtime store and drafted the 2-table schema migration. Before I wire the persistence adapter and retry queue, I need to confirm which storage backend and sync model you want as the default across desktop and mobile clients.',
        at: nowIso,
      },
    ]
    const dshOptions: QuestionOption[] = [
      {
        label: 'Keep SQLite with local write-through cache (Recommended)',
        description:
          'Zero external setup, instant offline reads on Glasses/Watch, and automatic Drizzle migrations.',
      },
      {
        label: 'Migrate directly to Postgres with Drizzle connection pooling',
        description:
          'Best when multiple hosts share one session database, but requires running a Postgres service.',
      },
      {
        label: 'Use ephemeral in-memory LRU cache with JSONL replay on boot',
        description:
          'Fastest writes with no disk schema migrations, but state rebuilds on every restart.',
      },
    ]
    const dshQuestionPrompt =
      'I finished drafting the 2-table schema and sync engine. Which persistence strategy should we default to for offline-first session caching across Desktop, Phone, Watch, and Glasses?'

    const existingDsh = ctx.db
      .select()
      .from(agent_sessions)
      .where(eq(agent_sessions.session_key, dshKey))
      .get()

    if (existingDsh) {
      ctx.db
        .update(agent_sessions)
        .set({
          provider: 'dsh',
          repo_name: repo,
          cwd: `/workspace/${repo}`,
          branch: 'main',
          status: 'waiting_question',
          summary: dshQuestionPrompt,
          last_tool: 'ask_user_question',
          recent_steps_json: JSON.stringify(dshSteps),
          turns_json: JSON.stringify(dshTurns),
          last_assistant_note: dshTurns[1]!.text,
          last_activity_at: nowIso,
        })
        .where(eq(agent_sessions.session_key, dshKey))
        .run()
    } else {
      ctx.db
        .insert(agent_sessions)
        .values({
          session_key: dshKey,
          provider: 'dsh',
          repo_name: repo,
          cwd: `/workspace/${repo}`,
          branch: 'main',
          status: 'waiting_question',
          summary: dshQuestionPrompt,
          last_tool: 'ask_user_question',
          recent_steps_json: JSON.stringify(dshSteps),
          turns_json: JSON.stringify(dshTurns),
          last_assistant_note: dshTurns[1]!.text,
          last_activity_at: nowIso,
        })
        .run()
    }

    ctx.db
      .update(pending_interactions)
      .set({ status: 'expired', decided_at: nowIso })
      .where(
        and(
          eq(pending_interactions.session_key, dshKey),
          eq(pending_interactions.status, 'pending'),
        ),
      )
      .run()

    const qRow = ctx.db
      .insert(pending_interactions)
      .values({
        interaction_key: `sim:q:${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        session_key: dshKey,
        provider: 'dsh',
        repo_name: repo,
        kind: 'question',
        title: 'Persistence',
        prompt: dshQuestionPrompt,
        options_json: JSON.stringify(dshOptions),
        question_id: 'storage',
        tool_name: 'ask_user_question',
        risk_level: 'low',
        status: 'pending',
        response_text: '',
        ipc_file: null,
        decided_at: null,
      })
      .returning()
      .get()

    // ── Demo Session 2: Claude Code session waiting on a test approval ──
    const claudeKey = 'sim:claude-auth'
    const claudeSteps: SessionStep[] = [
      { tool: 'Read', detail: 'src/auth.ts', status: 'done' },
      { tool: 'Edit', detail: 'src/auth.ts (Bearer token guard)', status: 'done' },
      { tool: 'Bash', detail: 'npm test -- --runInBand src/auth.test.ts', status: 'running' },
    ]
    const claudeTurns: ConversationTurn[] = [
      {
        role: 'user',
        text: 'Harden JWT Bearer header parsing so malformed authorization headers fail closed without throwing uncaught decode exceptions.',
        at: olderIso,
      },
      {
        role: 'agent',
        text: 'Updated verifyToken() in src/auth.ts to validate the Bearer prefix and token structure before decoding, and added 2 unit tests covering malformed headers. Ready to run the auth test suite to confirm everything passes.',
        at: earlierIso,
      },
    ]

    const existingClaude = ctx.db
      .select()
      .from(agent_sessions)
      .where(eq(agent_sessions.session_key, claudeKey))
      .get()

    if (existingClaude) {
      ctx.db
        .update(agent_sessions)
        .set({
          provider: 'claude',
          repo_name: 'auth-service',
          cwd: '/workspace/auth-service',
          branch: 'fix/jwt-guard',
          status: 'waiting_approval',
          summary: 'Run: npm test -- --runInBand src/auth.test.ts',
          last_tool: 'Bash',
          recent_steps_json: JSON.stringify(claudeSteps),
          turns_json: JSON.stringify(claudeTurns),
          last_assistant_note: claudeTurns[1]!.text,
          last_activity_at: earlierIso,
        })
        .where(eq(agent_sessions.session_key, claudeKey))
        .run()
    } else {
      ctx.db
        .insert(agent_sessions)
        .values({
          session_key: claudeKey,
          provider: 'claude',
          repo_name: 'auth-service',
          cwd: '/workspace/auth-service',
          branch: 'fix/jwt-guard',
          status: 'waiting_approval',
          summary: 'Run: npm test -- --runInBand src/auth.test.ts',
          last_tool: 'Bash',
          recent_steps_json: JSON.stringify(claudeSteps),
          turns_json: JSON.stringify(claudeTurns),
          last_assistant_note: claudeTurns[1]!.text,
          last_activity_at: earlierIso,
        })
        .run()
    }

    ctx.db
      .update(pending_interactions)
      .set({ status: 'expired', decided_at: nowIso })
      .where(
        and(
          eq(pending_interactions.session_key, claudeKey),
          eq(pending_interactions.status, 'pending'),
        ),
      )
      .run()

    const aRow = ctx.db
      .insert(pending_interactions)
      .values({
        interaction_key: `sim:a:${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        session_key: claudeKey,
        provider: 'claude',
        repo_name: 'auth-service',
        kind: 'approval',
        title: 'Bash',
        prompt: 'Run: npm test -- --runInBand src/auth.test.ts',
        options_json: null,
        tool_name: 'Bash',
        risk_level: 'low',
        status: 'pending',
        response_text: '',
        ipc_file: null,
        decided_at: null,
      })
      .returning()
      .get()

    return {
      result: {
        seeded: true,
        question_session: dshKey,
        question_id: qRow.id,
        approval_session: claudeKey,
        approval_id: aRow.id,
      },
    }
  },
})
