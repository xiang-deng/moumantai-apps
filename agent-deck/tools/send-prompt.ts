import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { desc, eq } from 'drizzle-orm'

import { agent_sessions } from '../schema.ts'
import {
  ellipsize,
  parseRecentSteps,
  parseTurns,
  sessionStatusRank,
  type ConversationTurn,
  type Provider,
  type SessionStep,
} from '../lib/risk.ts'
import { sendPromptToSession } from '../lib/session-control.ts'

export default defineTool({
  name: 'send_prompt',
  description:
    'Send a follow-up message or instruction to a DSH or Claude Code session (opens a native prompt sheet when invoked from UI without prompt text).',
  invocation: { model: true, ui: 'direct' },
  input: z.object({
    prompt: z
      .string()
      .trim()
      .min(1)
      .describe('Follow-up message or instruction for the coding agent'),
    session_key: z
      .string()
      .trim()
      .optional()
      .describe('Session key (omit to send to the top active session)'),
  }),
  execute: async (ctx, args) => {
    let session = args.session_key
      ? ctx.db
          .select()
          .from(agent_sessions)
          .where(eq(agent_sessions.session_key, args.session_key))
          .get()
      : undefined

    if (!session && !args.session_key) {
      const all = ctx.db
        .select()
        .from(agent_sessions)
        .orderBy(desc(agent_sessions.last_activity_at))
        .all()
        .sort((a, b) => sessionStatusRank(a.status) - sessionStatusRank(b.status))
      session = all[0]
    }

    if (!session) {
      return {
        result: null,
        error: args.session_key
          ? `Session "${args.session_key}" not found.`
          : 'No active coding session to message.',
      }
    }

    const provider: Provider = session.provider === 'dsh' ? 'dsh' : 'claude'
    const dispatched = await sendPromptToSession({
      provider,
      sessionKey: session.session_key,
      cwd: session.cwd,
      prompt: args.prompt,
      signal: ctx.signal,
    })

    if (!dispatched.dispatched) {
      return {
        result: null,
        error: dispatched.error ?? 'Failed to send follow-up prompt.',
      }
    }

    const nowIso = new Date().toISOString()
    const steps = parseRecentSteps(session.recent_steps_json)
    const step: SessionStep = {
      tool: 'Follow-up',
      detail: ellipsize(args.prompt, 54),
      status: dispatched.simulated ? 'running' : 'done',
    }
    const nextSteps: SessionStep[] = [...steps, step].slice(-6)

    const note = ellipsize(dispatched.reply_summary, 160)
    const existingTurns = parseTurns(session.turns_json)
    const addedTurns: ConversationTurn[] = [
      { role: 'user', text: ellipsize(args.prompt, 160), at: nowIso },
    ]
    if (note) {
      addedTurns.push({ role: 'agent', text: note, at: nowIso })
    }
    const nextTurns: ConversationTurn[] = [...existingTurns, ...addedTurns].slice(-6)

    ctx.db
      .update(agent_sessions)
      .set({
        status: 'running',
        summary: ellipsize(note || args.prompt, 84),
        last_tool: 'Follow-up',
        recent_steps_json: JSON.stringify(nextSteps),
        turns_json: JSON.stringify(nextTurns),
        ...(note ? { last_assistant_note: note } : {}),
        last_activity_at: nowIso,
      })
      .where(eq(agent_sessions.session_key, session.session_key))
      .run()

    return {
      result: {
        success: true,
        session_key: session.session_key,
        simulated: dispatched.simulated,
        reply_summary: note,
      },
    }
  },
})
