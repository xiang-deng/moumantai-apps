/**
 * `read_pane` — return the cached viewport for one pane.
 *
 * This is the tool the chat agent uses to answer semantic questions
 * ("is anything waiting for me?", "what's in my dev server?"). The agent
 * reads the viewport text and applies its own judgment — the app does no
 * parsing or pattern matching.
 */

import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { eq } from 'drizzle-orm'
import { cache_panes } from '../schema.ts'

export default defineTool({
  name: 'read_pane',
  description:
    'Return the cached viewport text (~50 lines, plain text) of a single ' +
    'zellij pane, plus its metadata. Use the pane_key returned by list_panes. ' +
    'Reads from cache; for fresh data call refresh_panes first.',
  input: z.object({
    pane_key: z.string().min(1)
      .describe('Pane key in the form `session_name:pane_id` (returned by list_panes).'),
  }),
  execute: async (ctx, args) => {
    const row = ctx.db
      .select()
      .from(cache_panes)
      .where(eq(cache_panes.pane_key, args.pane_key))
      .get()
    if (!row) {
      return { result: null, error: `No pane found for pane_key=${args.pane_key}. It may have been closed.` }
    }
    return {
      result: {
        pane_key: row.pane_key,
        session_name: row.session_name,
        command: row.command,
        cwd: row.cwd,
        tab_name: row.tab_name,
        is_focused: row.is_focused === 1,
        exited: row.exited === 1,
        exit_status: row.exit_status,
        last_changed_at: row.last_changed_at,
        output_rate_per_min: row.output_rate_per_min,
        viewport: row.viewport_text ?? '',
      },
    }
  },
})
