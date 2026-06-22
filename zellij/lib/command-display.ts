/**
 * Pick the most informative pane header. `pane_title` wins when meaningful,
 * then `terminal_command` (only set for `zellij run` panes), then the binary
 * basename. "Meaningful" rejects empty, matches with command/basename/cwd,
 * and bare path-like strings without spaces.
 */
export function deriveHeader(p: {
  command: string | null
  terminal_command: string | null
  pane_title: string | null
  cwd: string | null
}): string {
  const basename = (p.command ?? '').split(/[/\\]/).pop()?.split(' ')[0] || '(no command)'
  if (isMeaningful(p.pane_title, p.command, basename, p.cwd)) return p.pane_title!
  if (isMeaningful(p.terminal_command, p.command, basename, p.cwd)) return p.terminal_command!
  return basename
}

/** Clip with trailing ellipsis (keep the start). */
export function ellipsizeHead(s: string, max: number): string {
  if (s.length <= max) return s
  return s.slice(0, max - 1).trimEnd() + '…'
}

/** Clip with leading ellipsis (keep the tail — meaningful for paths). */
export function ellipsizeTail(s: string, max: number): string {
  if (s.length <= max) return s
  return '…' + s.slice(s.length - max + 1).trimStart()
}

function isMeaningful(
  s: string | null,
  command: string | null,
  basename: string,
  cwd: string | null,
): boolean {
  if (!s) return false
  if (s === command || s === basename) return false
  if (cwd && s === cwd) return false
  if ((s.startsWith('/') || s.startsWith('~')) && !s.includes(' ')) return false
  return true
}
