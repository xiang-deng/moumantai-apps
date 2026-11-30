/**
 * `list_panes` — slim list of all currently-tracked panes.
 *
 * Used by the chat agent for "what's running?" queries. Returns one row per
 * pane with enough metadata to disambiguate ("the cargo watch in api/") but
 * not the full viewport (use `read_pane` for that).
 */

import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { asc } from 'drizzle-orm'
import { cache_panes } from '../schema.ts'

export default defineTool({
  name: 'list_panes',
  description:
    'List all currently-tracked zellij panes across all sessions. Returns ' +
    'pane_key (use with read_pane / view_pane), command, cwd, session, tab, ' +
    'exit status, last-changed timestamp, and the tail line of each pane.',
  input: z.object({}),
  execute: async (ctx) => {
    const rows = ctx.db
      .select({
        pane_key: cache_panes.pane_key,
        session_name: cache_panes.session_name,
        tab_name: cache_panes.tab_name,
        command: cache_panes.command,
        cwd: cache_panes.cwd,
        exited: cache_panes.exited,
        exit_status: cache_panes.exit_status,
        is_focused: cache_panes.is_focused,
        last_changed_at: cache_panes.last_changed_at,
        tail_line: cache_panes.tail_line,
      })
      .from(cache_panes)
      .orderBy(asc(cache_panes.session_name), asc(cache_panes.pane_id))
      .all()
    return { result: { panes: rows, count: rows.length } }
  },
})
