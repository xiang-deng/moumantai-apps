import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { and, desc, eq } from 'drizzle-orm'

import { agent_sessions, pending_interactions } from '../schema.ts'
import { getDshSessionBridge } from '../lib/dsh-bridge.ts'
import { pendingPathForDecision, writeIpcDecision } from '../lib/ipc.ts'
import { ellipsize, parseRecentSteps, sessionStatusRank, type SessionStep } from '../lib/risk.ts'

export default defineTool({
  name: 'stop_session',
  description:
    'Cancel an active DSH turn or interrupt a waiting Claude Code session, closing any pending interactions.',
  invocation: { model: true, ui: 'direct' },
  input: z.object({
    session_key: z
      .string()
      .trim()
      .optional()
      .describe('Session key to stop (omit to stop the top active session)'),
    reason: z.string().trim().optional().describe('Optional stop note'),
  }),
  execute: async (ctx, args) => {
    let target = args.session_key
      ? ctx.db
          .select()
          .from(agent_sessions)
          .where(eq(agent_sessions.session_key, args.session_key))
          .get()
      : undefined

    if (!target && !args.session_key) {
      const all = ctx.db
        .select()
        .from(agent_sessions)
        .orderBy(desc(agent_sessions.last_activity_at))
        .all()
        .sort((a, b) => sessionStatusRank(a.status) - sessionStatusRank(b.status))
      target = all[0]
    }

    if (!target) {
      return {
        result: null,
        error: args.session_key
          ? `Session "${args.session_key}" not found.`
          : 'No active coding session to stop.',
      }
    }

    const reason = args.reason || 'Stopped from Agent Deck'
    const nowIso = new Date().toISOString()

    // Cancel live DSH turn if DSH-backed
    if (target.session_key.startsWith('dsh:')) {
      const bridge = getDshSessionBridge()
      if (bridge) {
        await bridge.cancelSession({ sessionId: target.session_key.replace(/^dsh:/, '') }).catch(() => {})
      }
    }

    // Close pending interactions for this session
    const pendingReqs = ctx.db
      .select()
      .from(pending_interactions)
      .where(
        and(
          eq(pending_interactions.session_key, target.session_key),
          eq(pending_interactions.status, 'pending'),
        ),
      )
      .all()

    let closedCount = 0
    for (const req of pendingReqs) {
      if (req.ipc_file) {
        writeIpcDecision({
          ipcFile: req.ipc_file,
          requestId: req.interaction_key.replace(/^ipc:/, ''),
          kind: req.kind === 'question' ? 'question' : 'approval',
          behavior: 'deny',
          message: reason,
          pendingFile: pendingPathForDecision(req.ipc_file),
        })
      }
      ctx.db
        .update(pending_interactions)
        .set({ status: 'denied', response_text: reason, decided_at: nowIso })
        .where(eq(pending_interactions.id, req.id))
        .run()
      closedCount++
    }

    const steps = parseRecentSteps(target.recent_steps_json)
    const stopStep: SessionStep = { tool: 'Stop', detail: ellipsize(reason, 54), status: 'error' }
    const nextSteps: SessionStep[] = [...steps, stopStep].slice(-6)

    ctx.db
      .update(agent_sessions)
      .set({
        status: 'idle',
        summary: ellipsize(reason, 84),
        recent_steps_json: JSON.stringify(nextSteps),
        last_activity_at: nowIso,
      })
      .where(eq(agent_sessions.session_key, target.session_key))
      .run()

    return {
      result: {
        success: true,
        session_key: target.session_key,
        status: 'idle',
        closed_interactions: closedCount,
      },
    }
  },
})
