import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { and, desc, eq } from 'drizzle-orm'

import { agent_sessions, pending_interactions } from '../schema.ts'
import { getDshSessionBridge } from '../lib/dsh-bridge.ts'
import { pendingPathForDecision, writeIpcDecision } from '../lib/ipc.ts'
import { ellipsize } from '../lib/risk.ts'

export default defineTool({
  name: 'deny_request',
  description:
    'Deny a pending DSH or Claude Code permission request with an optional reason.',
  invocation: { model: true, ui: 'direct' },
  input: z.object({
    request_id: z
      .string()
      .trim()
      .optional()
      .describe('Pending interaction ID (omit to deny the top pending approval)'),
    reason: z.string().trim().optional().describe('Optional denial reason'),
  }),
  execute: async (ctx, args) => {
    let target = args.request_id
      ? ctx.db
          .select()
          .from(pending_interactions)
          .where(eq(pending_interactions.id, args.request_id))
          .get()
      : undefined

    if (!target && !args.request_id) {
      target = ctx.db
        .select()
        .from(pending_interactions)
        .where(
          and(
            eq(pending_interactions.status, 'pending'),
            eq(pending_interactions.kind, 'approval'),
          ),
        )
        .orderBy(desc(pending_interactions.createdAt))
        .get()
    }

    if (!target) {
      return {
        result: null,
        error: args.request_id
          ? `Approval request "${args.request_id}" not found.`
          : 'No pending approval requests.',
      }
    }

    if (target.status !== 'pending') {
      return { result: null, error: `Approval request "${target.id}" is already ${target.status}.` }
    }

    const reason = args.reason ?? 'Denied from Agent Deck'
    let delivered = false

    if (target.interaction_key.startsWith('dsh:')) {
      const bridge = getDshSessionBridge()
      if (!bridge) return { result: null, error: 'DSH session bridge is unavailable.' }
      const res = await bridge.decideApproval({
        interactionKey: target.interaction_key,
        sessionId: target.session_key.replace(/^dsh:/, ''),
        allow: false,
        reason,
      })
      if (!res.ok) return { result: null, error: res.message }
      delivered = true
    } else if (target.ipc_file) {
      delivered = writeIpcDecision({
        ipcFile: target.ipc_file,
        requestId: target.interaction_key.replace(/^ipc:/, ''),
        kind: target.kind === 'question' ? 'question' : 'approval',
        behavior: 'deny',
        message: reason,
        pendingFile: pendingPathForDecision(target.ipc_file),
      })
    } else {
      delivered = true
    }

    const nowIso = new Date().toISOString()
    ctx.db
      .update(pending_interactions)
      .set({ status: 'denied', response_text: reason, decided_at: nowIso })
      .where(eq(pending_interactions.id, target.id))
      .run()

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

    const nextStatus = remaining.some((r) => r.kind === 'question')
      ? 'waiting_question'
      : remaining.length > 0
        ? 'waiting_approval'
        : 'idle'

    ctx.db
      .update(agent_sessions)
      .set({
        status: nextStatus,
        summary: ellipsize(`Denied: ${target.prompt}`, 84),
        last_activity_at: nowIso,
      })
      .where(eq(agent_sessions.session_key, target.session_key))
      .run()

    return {
      result: {
        success: true,
        request_id: target.id,
        session_key: target.session_key,
        status: 'denied',
        delivered,
      },
    }
  },
})
