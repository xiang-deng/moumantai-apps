/**
 * Thin async wrappers around the zellij CLI.
 *
 * Uses `child_process.execFile` (no shell) so session/pane names don't need
 * escaping. Each call returns after one execution — no long-lived subprocesses.
 * ENOENT is surfaced as `ZellijNotInstalledError`; callers handle it separately
 * from transient hiccups.
 */

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileP = promisify(execFile)

/** Cap on the size we accept from a single zellij invocation (stdout). */
const MAX_BUFFER_BYTES = 1024 * 1024 // 1 MiB — list-panes JSON for 50 panes is well under this

export interface ZellijCliOptions {
  /** Binary path. Defaults to 'zellij' (PATH lookup). */
  binary?: string
  /** Timeout per CLI call, milliseconds. */
  timeoutMs?: number
}

const DEFAULT_OPTS: Required<ZellijCliOptions> = {
  binary: 'zellij',
  timeoutMs: 5_000,
}

function opts(o: ZellijCliOptions = {}): Required<ZellijCliOptions> {
  return { binary: o.binary ?? DEFAULT_OPTS.binary, timeoutMs: o.timeoutMs ?? DEFAULT_OPTS.timeoutMs }
}

export class ZellijNotInstalledError extends Error {
  constructor(binary: string) {
    super(`zellij binary not found: ${binary}. Install zellij or set zellij_binary in this app's config.json.`)
    this.name = 'ZellijNotInstalledError'
  }
}

function isEnoent(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === 'ENOENT'
}

async function run(args: string[], o: ZellijCliOptions): Promise<string> {
  const { binary, timeoutMs } = opts(o)
  try {
    const { stdout } = await execFileP(binary, args, {
      timeout: timeoutMs,
      maxBuffer: MAX_BUFFER_BYTES,
      encoding: 'utf8',
    })
    return stdout
  } catch (err) {
    if (isEnoent(err)) throw new ZellijNotInstalledError(binary)
    throw err
  }
}

/**
 * List active session names (`--short` = one name per line, no formatting).
 * Returns [] when no sessions are active — older zellij versions exit
 * non-zero in that state, so we tolerate a non-zero exit and treat empty
 * stdout as zero sessions.
 */
export async function listSessions(o: ZellijCliOptions = {}): Promise<string[]> {
  let stdout: string
  try {
    stdout = await run(['list-sessions', '--short'], o)
  } catch (err) {
    if (err instanceof ZellijNotInstalledError) throw err
    // Non-zero exit = no active sessions on older versions; treat as empty.
    const e = err as { stdout?: string }
    stdout = e.stdout ?? ''
  }
  return stdout.split('\n').map((s) => s.trim()).filter((s) => s.length > 0)
}

// --- list-panes ------------------------------------------------------------

/** Raw pane shape from `zellij action list-panes --json`. All fields optional
 *  in zellij output; `parse-list-panes.ts` enforces the subset we depend on. */
export interface RawZellijPane {
  id?: number | string
  is_plugin?: boolean
  is_focused?: boolean
  is_floating?: boolean
  title?: string
  pane_command?: string
  terminal_command?: string | null
  pane_cwd?: string
  exited?: boolean
  exit_status?: number | null
  pane_x?: number
  pane_y?: number
  pane_rows?: number
  pane_columns?: number
  tab_id?: number | string
  tab_name?: string
}

/**
 * `zellij --session NAME action list-panes --json` → raw JSON shape. May
 * throw `ZellijNotInstalledError`; other errors propagate to the caller.
 *
 * Zellij returns either a flat array of panes OR (in some versions) an
 * object keyed by tab — the parser normalizes both shapes.
 */
export async function listPanesJson(
  session: string,
  o: ZellijCliOptions = {},
): Promise<unknown> {
  const stdout = await run(
    ['--session', session, 'action', 'list-panes', '--json'],
    o,
  )
  return JSON.parse(stdout)
}

// --- dump-screen -----------------------------------------------------------

/**
 * `zellij action dump-screen --pane-id ID` → plain-text viewport.
 *
 * No `--full` (viewport only, not scrollback). No `--ansi` (zellij strips
 * ANSI by default). Pane id is passed verbatim from `pane_id` — zellij
 * versions vary between integer, "terminal_5", and per-tab index forms.
 * Throws `ZellijNotInstalledError` or propagates execFile errors; callers
 * should catch to skip a closed pane.
 */
export async function dumpScreen(
  session: string,
  paneId: string,
  o: ZellijCliOptions = {},
): Promise<string> {
  return await run(
    ['--session', session, 'action', 'dump-screen', '--pane-id', paneId],
    o,
  )
}
