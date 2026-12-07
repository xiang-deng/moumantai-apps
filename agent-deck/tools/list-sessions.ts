import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { desc, eq } from 'drizzle-orm'

import { agent_sessions, pending_interactions } from '../schema.ts'
import { parseOptions, parseRecentSteps, parseTurns, sessionStatusRank } from '../lib/risk.ts'

export default defineTool({
  name: 'list_sessions',
  description:
    'List tracked DSH and Claude Code coding sessions with progress, recent Q&A turns, and pending questions or approvals.',
  invocation: { model: true, ui: 'direct' },
  input: z.object({
    provider: z
      .enum(['all', 'dsh', 'claude'])
      .optional()
      .describe("Optional provider filter ('all' | 'dsh' | 'claude')"),
    limit: z.number().int().min(1).max(30).optional().describe('Max sessions to return (default 15)'),
  }),
  execute: async (ctx, args) => {
    const provider = args.provider ?? 'all'
    const limit = args.limit ?? 15

    const pendingRows = ctx.db
      .select()
      .from(pending_interactions)
      .where(eq(pending_interactions.status, 'pending'))
      .orderBy(desc(pending_interactions.createdAt))
      .all()

    const sessionRows = ctx.db
      .select()
      .from(agent_sessions)
      .orderBy(desc(agent_sessions.last_activity_at))
      .all()
      .filter((s) => provider === 'all' || s.provider === provider)
      .sort((a, b) => {
        const rank = sessionStatusRank(a.status) - sessionStatusRank(b.status)
        if (rank !== 0) return rank
        return b.last_activity_at.localeCompare(a.last_activity_at)
      })
      .slice(0, limit)

    return {
      result: {
        pending_count: pendingRows.length,
        sessions: sessionRows.map((s) => ({
          session_key: s.session_key,
          provider: s.provider,
          repo_name: s.repo_name,
          branch: s.branch,
          status: s.status,
          summary: s.summary,
          last_tool: s.last_tool,
          last_activity_at: s.last_activity_at,
          recent_steps: parseRecentSteps(s.recent_steps_json),
          turns: parseTurns(s.turns_json),
        })),
        pending_interactions: pendingRows
          .filter((p) => provider === 'all' || p.provider === provider)
          .map((p) => ({
            id: p.id,
            interaction_key: p.interaction_key,
            session_key: p.session_key,
            provider: p.provider,
            kind: p.kind,
            title: p.title,
            prompt: p.prompt,
            options: parseOptions(p.options_json),
            risk_level: p.risk_level,
          })),
      },
    }
  },
})
