/**
 * Presentation helpers, risk classifier, and structured parsers for Agent Deck (v0.6).
 *
 * All returned icon names strictly belong to the cross-device `MaterialIcons.kt`
 * whitelist so Android Phone and Wear OS Watch render zero `?` fallbacks.
 */

export type Provider = 'dsh' | 'claude'
export type SessionStatus =
  | 'waiting_question'
  | 'waiting_approval'
  | 'running'
  | 'done'
  | 'failed'
  | 'idle'
export type InteractionKind = 'question' | 'approval'
export type RiskLevel = 'low' | 'medium' | 'high'

export interface QuestionOption {
  label: string
  description?: string
}

export interface SessionStep {
  tool: string
  detail: string
  status: 'done' | 'running' | 'error'
}

export interface ConversationTurn {
  role: 'user' | 'agent'
  text: string
  at: string
}

export interface RiskClassification {
  risk_level: RiskLevel
  summary: string
}

const HIGH_RISK_PATTERNS: ReadonlyArray<{ re: RegExp; tag: string }> = [
  { re: /\bgit\s+push\b/i, tag: 'Push to remote' },
  { re: /\bgit\s+reset\s+--hard\b/i, tag: 'Hard git reset' },
  { re: /\bgit\s+clean\s+-[a-z]*f/i, tag: 'Delete untracked files' },
  { re: /\brm\s+-[a-z]*r[a-z]*f|\brm\s+-[a-z]*f[a-z]*r/i, tag: 'Recursive force delete' },
  { re: /\brm\s+/i, tag: 'Delete files' },
  { re: /\bsudo\b/i, tag: 'Elevated sudo command' },
  { re: /\.env(\.[a-z0-9_-]+)?\b/i, tag: 'Access .env secrets' },
  { re: /\bdrop\s+(table|database|schema)\b/i, tag: 'Drop SQL schema' },
  { re: /\btruncate\s+table\b/i, tag: 'Truncate SQL table' },
  { re: /\bdelete\s+from\b/i, tag: 'Delete SQL rows' },
  { re: /\bchmod\s+777\b/i, tag: 'World-writable chmod' },
  { re: /\bcurl\b[^|]*\|\s*(ba)?sh\b/i, tag: 'Pipe remote script to shell' },
  { re: /\bnpm\s+publish\b|\bpnpm\s+publish\b/i, tag: 'Publish package' },
]

const LOW_RISK_TOOLS = new Set([
  'Read',
  'Glob',
  'Grep',
  'LS',
  'View',
  'Find',
  'WebFetch',
  'WebSearch',
  'TodoRead',
])

const LOW_RISK_COMMANDS: ReadonlyArray<RegExp> = [
  /^\s*(npm|pnpm|yarn|bun)\s+(run\s+)?(test|lint|typecheck|check|build)\b/i,
  /^\s*(npx\s+)?(vitest|jest|pytest|mocha|tsc\b.*--noEmit|eslint|ruff)\b/i,
  /^\s*git\s+(status|diff|log|branch|show|rev-parse)\b/i,
  /^\s*(ls|dir|pwd|cat|head|tail|wc|echo|which|where|node\s+-v)\b/i,
]

export function ellipsize(value: string, maxLen: number): string {
  const clean = value.replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLen) return clean
  if (maxLen <= 1) return clean.slice(0, maxLen)
  return `${clean.slice(0, maxLen - 1)}…`
}

export function repoNameFromCwd(cwd: string | undefined): string {
  if (!cwd) return 'workspace'
  const cleaned = cwd.replace(/[\\/]+$/, '')
  const parts = cleaned.split(/[\\/]/)
  return parts[parts.length - 1] || 'workspace'
}

export function formatCommandPreview(toolName: string, toolInput: unknown): string {
  if (typeof toolInput === 'string') {
    return ellipsize(toolInput, 100) || toolName
  }
  if (toolInput && typeof toolInput === 'object') {
    const obj = toolInput as Record<string, unknown>
    const cmd = obj['command'] ?? obj['cmd']
    if (typeof cmd === 'string' && cmd.trim()) return ellipsize(cmd, 100)
    const fp = obj['file_path'] ?? obj['path'] ?? obj['target_file'] ?? obj['notebook_path']
    if (typeof fp === 'string' && fp.trim()) {
      const shortPath = fp.split(/[\\/]/).slice(-2).join('/')
      return ellipsize(`${toolName}: ${shortPath}`, 100)
    }
    const pattern = obj['pattern'] ?? obj['query'] ?? obj['url']
    if (typeof pattern === 'string' && pattern.trim()) {
      return ellipsize(`${toolName}: ${pattern}`, 100)
    }
    try {
      return ellipsize(JSON.stringify(obj), 100)
    } catch {
      return toolName
    }
  }
  return toolName
}

export function classifyRisk(toolName: string, commandPreview: string): RiskClassification {
  const combined = `${toolName} ${commandPreview}`.trim()
  let risk_level: RiskLevel = 'medium'
  let hintTag: string | undefined

  for (const { re, tag } of HIGH_RISK_PATTERNS) {
    if (re.test(combined)) {
      risk_level = 'high'
      hintTag = tag
      break
    }
  }

  if (risk_level !== 'high') {
    if (LOW_RISK_TOOLS.has(toolName) || LOW_RISK_COMMANDS.some((re) => re.test(commandPreview))) {
      risk_level = 'low'
    }
  }

  const baseAction =
    toolName === 'Bash' || toolName === 'Shell' || toolName === 'Run' || toolName === 'bash'
      ? `Run: ${commandPreview}`
      : commandPreview.toLowerCase().startsWith(toolName.toLowerCase())
        ? commandPreview
        : `${toolName}: ${commandPreview}`

  const summary = ellipsize(hintTag ? `${hintTag} · ${commandPreview}` : baseAction, 72)
  return { risk_level, summary }
}

export function providerLabel(provider: string): string {
  return provider === 'dsh' ? 'DSH' : 'Claude'
}

export function sessionStatusRank(status: string): number {
  switch (status) {
    case 'waiting_question':
      return 0
    case 'waiting_approval':
      return 1
    case 'running':
      return 2
    case 'failed':
      return 3
    case 'done':
      return 4
    default:
      return 5
  }
}

export function sessionStatusLabel(status: string): string {
  switch (status) {
    case 'waiting_question':
      return 'Question'
    case 'waiting_approval':
      return 'Approval'
    case 'running':
      return 'Working'
    case 'done':
      return 'Done'
    case 'failed':
      return 'Failed'
    default:
      return 'Idle'
  }
}

export function sessionStatusGlyph(status: string): string {
  switch (status) {
    case 'waiting_question':
      return '?'
    case 'waiting_approval':
      return '!'
    case 'running':
      return '▸'
    case 'done':
      return '✓'
    case 'failed':
      return '×'
    default:
      return '·'
  }
}

/** Verified MaterialIcons.kt icon names only. */
export function sessionStatusIcon(status: string): string {
  switch (status) {
    case 'waiting_question':
      return 'chat'
    case 'waiting_approval':
      return 'warning'
    case 'running':
      return 'play_arrow'
    case 'done':
      return 'check_circle'
    case 'failed':
      return 'error'
    default:
      return 'schedule'
  }
}

export function sessionStatusColor(status: string): string {
  switch (status) {
    case 'waiting_question':
      return 'primary'
    case 'waiting_approval':
      return 'tertiary'
    case 'running':
      return 'primary'
    case 'done':
      return 'secondary'
    case 'failed':
      return 'error'
    default:
      return 'onSurfaceVariant'
  }
}

export function riskIcon(risk: string): string {
  switch (risk) {
    case 'high':
      return 'error'
    case 'medium':
      return 'warning'
    default:
      return 'info'
  }
}

export function riskColor(risk: string): string {
  switch (risk) {
    case 'high':
      return 'error'
    case 'medium':
      return 'tertiary'
    default:
      return 'primary'
  }
}

export function riskShortBadge(risk: string): string {
  switch (risk) {
    case 'high':
      return 'HIGH'
    case 'medium':
      return 'MED'
    default:
      return 'LOW'
  }
}

export function parseOptions(json: string | null | undefined): QuestionOption[] {
  if (!json) return []
  try {
    const arr = JSON.parse(json)
    if (!Array.isArray(arr)) return []
    const out: QuestionOption[] = []
    for (const item of arr) {
      if (item && typeof item === 'object' && typeof (item as Record<string, unknown>)['label'] === 'string') {
        const rec = item as Record<string, unknown>
        const label = String(rec['label']).trim()
        if (!label) continue
        const desc = typeof rec['description'] === 'string' && rec['description'].trim()
          ? rec['description'].trim()
          : undefined
        out.push(desc ? { label, description: desc } : { label })
      }
    }
    return out.slice(0, 6)
  } catch {
    return []
  }
}

export function parseRecentSteps(json: string | null | undefined): SessionStep[] {
  if (!json) return []
  try {
    const arr = JSON.parse(json)
    if (!Array.isArray(arr)) return []
    const out: SessionStep[] = []
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue
      const rec = item as Record<string, unknown>
      const tool = typeof rec['tool'] === 'string' ? rec['tool'] : 'Step'
      const detail = typeof rec['detail'] === 'string' ? rec['detail'] : ''
      const rawStatus = rec['status']
      const status: SessionStep['status'] =
        rawStatus === 'running' || rawStatus === 'error' ? rawStatus : 'done'
      out.push({ tool, detail, status })
    }
    return out.slice(-6)
  } catch {
    return []
  }
}

export function parseTurns(json: string | null | undefined): ConversationTurn[] {
  if (!json) return []
  try {
    const arr = JSON.parse(json)
    if (!Array.isArray(arr)) return []
    const out: ConversationTurn[] = []
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue
      const rec = item as Record<string, unknown>
      const role = rec['role'] === 'user' ? 'user' : 'agent'
      const text = typeof rec['text'] === 'string' ? rec['text'].trim() : ''
      if (!text) continue
      const at = typeof rec['at'] === 'string' ? rec['at'] : ''
      out.push({ role, text, at })
    }
    return out.slice(-6)
  } catch {
    return []
  }
}

export function formatRelativeTime(iso: string | null | undefined, nowMs = Date.now()): string {
  if (!iso) return ''
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return ''
  const diffSec = Math.max(0, Math.round((nowMs - ts) / 1000))
  if (diffSec < 60) return `${diffSec}s`
  const diffMin = Math.round(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m`
  const diffHr = Math.round(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h`
  return `${Math.round(diffHr / 24)}d`
}
