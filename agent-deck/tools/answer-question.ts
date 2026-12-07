import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { and, desc, eq } from 'drizzle-orm'

import { agent_sessions, pending_interactions } from '../schema.ts'
import { getDshSessionBridge } from '../lib/dsh-bridge.ts'
import { pendingPathForDecision, writeIpcDecision } from '../lib/ipc.ts'
import { ellipsize, parseTurns, type ConversationTurn } from '../lib/risk.ts'

export default defineTool({
  name: 'answer_question',
  description:
    'Answer a pending structured question from DSH (`ask_user_question`) or Claude Code (`AskUserQuestion`). Omit `answer` from UI to open a native custom answer sheet.',
  invocation: { model: true, ui: 'direct' },
  input: z.object({
    answer: z
      .string()
      .trim()
      .min(1)
      .describe('Selected option label or custom answer text'),
    interaction_id: z
      .string()
      .trim()
      .optional()
      .describe('Pending interaction ID (omit to answer the top pending question)'),
    custom: z
      .string()
      .trim()
      .optional()
      .describe('Optional additional custom note alongside the chosen option'),
  }),
  execute: async (ctx, args) => {
    let target = args.interaction_id
      ? ctx.db
          .select()
          .from(pending_interactions)
          .where(eq(pending_interactions.id, args.interaction_id))
          .get()
      : undefined

    if (!target && !args.interaction_id) {
      target = ctx.db
        .select()
        .from(pending_interactions)
        .where(
          and(
            eq(pending_interactions.status, 'pending'),
            eq(pending_interactions.kind, 'question'),
          ),
        )
        .orderBy(desc(pending_interactions.createdAt))
        .get()
    }

    if (!target) {
      return {
        result: null,
        error: args.interaction_id
          ? `Question "${args.interaction_id}" not found.`
          : 'No pending agent question to answer.',
      }
    }

    if (target.status !== 'pending') {
      return {
        result: null,
        error: `Question "${target.id}" is already ${target.status}.`,
      }
    }

    const answerText = args.custom?.trim() ? `${args.answer} (${args.custom.trim()})` : args.answer
    let delivered = false
    let deliveryNote = 'Recorded answer'

    // 1. DSH-native bridge delivery
    if (target.interaction_key.startsWith('dsh:')) {
      const bridge = getDshSessionBridge()
      if (!bridge) {
        return { result: null, error: 'DSH session bridge is unavailable.' }
      }
      const rawSessionId = target.session_key.replace(/^dsh:/, '')
      const res = await bridge.answerQuestion({
        interactionKey: target.interaction_key,
        sessionId: rawSessionId,
        answer: args.answer,
        ...(args.custom ? { custom: args.custom } : {}),
        ...(target.call_id ? { callId: target.call_id } : {}),
        ...(target.question_id ? { questionId: target.question_id } : {}),
      })
      if (!res.ok) return { result: null, error: res.message }
      delivered = true
      deliveryNote = res.message
    }
    // 2. Claude Code PreToolUse:AskUserQuestion file-IPC delivery
    else if (target.ipc_file) {
      delivered = writeIpcDecision({
        ipcFile: target.ipc_file,
        requestId: target.interaction_key.replace(/^ipc:/, ''),
        kind: 'question',
        behavior: 'allow',
        answer: args.answer,
        ...(args.custom ? { custom: args.custom } : {}),
        message: `Answered: ${answerText}`,
        pendingFile: pendingPathForDecision(target.ipc_file),
      })
      deliveryNote = delivered
        ? `Sent "${ellipsize(answerText, 40)}" to Claude Code`
        : 'Failed to write Claude Code IPC decision'
    }
    // 3. Simulated demo session
    else {
      delivered = true
      deliveryNote = `Answered "${ellipsize(answerText, 40)}" (demo)`
    }

    const nowIso = new Date().toISOString()
    ctx.db
      .update(pending_interactions)
      .set({
        status: 'answered',
        response_text: ellipsize(answerText, 120),
        decided_at: nowIso,
      })
      .where(eq(pending_interactions.id, target.id))
      .run()

    // Update parent session conversation & status
    const session = ctx.db
      .select()
      .from(agent_sessions)
      .where(eq(agent_sessions.session_key, target.session_key))
      .get()

    if (session) {
      const remaining = ctx.db
        .select()
        .from(pending_interactions)
        .where(
          and(
            eq(pending_interactions.session_key, target.session_key),
            eq(pending_interactions.status, 'pending'),
          ),
        )
        .all()

      const turns = parseTurns(session.turns_json)
      const addedTurns: ConversationTurn[] = [
        { role: 'user', text: ellipsize(answerText, 160), at: nowIso },
      ]
      if (target.interaction_key.startsWith('sim:')) {
        addedTurns.push({
          role: 'agent',
          text: `Using ${ellipsize(answerText, 48)}. Applying changes and running verification now.`,
          at: nowIso,
        })
      }
      const nextTurns: ConversationTurn[] = [...turns, ...addedTurns].slice(-6)

      const nextStatus = remaining.some((r) => r.kind === 'question')
        ? 'waiting_question'
        : remaining.length > 0
          ? 'waiting_approval'
          : 'running'

      const lastAgent = [...nextTurns].reverse().find((t) => t.role === 'agent')
      ctx.db
        .update(agent_sessions)
        .set({
          status: nextStatus,
          summary: ellipsize(`Answered: ${answerText}`, 84),
          turns_json: JSON.stringify(nextTurns),
          ...(lastAgent ? { last_assistant_note: lastAgent.text } : {}),
          last_activity_at: nowIso,
        })
        .where(eq(agent_sessions.session_key, target.session_key))
        .run()
    }

    return {
      result: {
        success: true,
        interaction_id: target.id,
        session_key: target.session_key,
        answer: answerText,
        delivered,
        message: deliveryNote,
      },
    }
  },
})
