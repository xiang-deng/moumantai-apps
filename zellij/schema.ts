/**
 * Zellij app Drizzle schema.
 *
 * One table — `cache_panes`. Mirrors pane state polled via
 * `zellij action list-panes --json` + `dump-screen`. Refresh tasks write,
 * resolvers read. Transient in-memory state (missedCount, outputRateWindow)
 * lives in the refresh task module and rebuilds on restart.
 *
 * Generate migrations: `npm run migrate-gen` (= `moumantai app migrate-gen .`)
 */

import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core'

export const cache_panes = sqliteTable('cache_panes', {
  // `${session_name}:${pane_id}` — stable within a zellij run; resets on
  // zellij restart (pane IDs are not persistent without pinning).
  pane_key: text('pane_key').primaryKey(),
  session_name: text('session_name').notNull(),
  pane_id: text('pane_id').notNull(),                          // 'terminal_<n>'
  tab_id: text('tab_id'),
  tab_name: text('tab_name'),
  command: text('command'),                                    // pane_command from list-panes — binary basename
  terminal_command: text('terminal_command'),                  // full argv string; only set for `zellij run` command panes
  pane_title: text('pane_title'),                              // zellij's `title` field — OSC 2 from shell, rename-pane, or default to binary path
  cwd: text('cwd'),                                            // pane_cwd
  is_focused: integer('is_focused').notNull().default(0),      // 0/1
  is_floating: integer('is_floating').notNull().default(0),    // 0/1
  exited: integer('exited').notNull().default(0),              // 0/1
  exit_status: integer('exit_status'),                         // null until exited
  // ~50 lines of plain text (no ANSI), capped at ~5KB. Replaced each poll.
  viewport_text: text('viewport_text'),
  viewport_hash: text('viewport_hash'),                        // sha-256
  last_changed_at: integer('last_changed_at').notNull(),       // unix sec; bumped on hash change
  output_rate_per_min: integer('output_rate_per_min').notNull().default(0),
  tail_line: text('tail_line'),                                // last non-blank visible line
  first_seen_at: integer('first_seen_at').notNull(),
  polled_at: integer('polled_at').notNull(),
}, (t) => [
  index('cache_panes_session_idx').on(t.session_name),       // resolver ORDER BY session
  index('cache_panes_last_changed_idx').on(t.last_changed_at), // resolver active/quiet sectioning
])
