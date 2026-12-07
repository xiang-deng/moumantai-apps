/**
 * In-process reader for `@moumantai/dsh-companion`'s DSH-native session bridge.
 *
 * When Moumantai runs inside DSH Desktop or DSH Web, `@moumantai/dsh-companion`
 * mounts `DshSessionBridge` on `globalThis[DSH_SESSION_BRIDGE_SYMBOL]`, giving
 * Agent Deck direct zero-latency access to DSH coding sessions, live questions,
 * approvals, follow-ups, and cancel. When running standalone, this returns
 * `undefined` and Agent Deck seamlessly runs on Claude Code + Demo sessions.
 */

export const DSH_SESSION_BRIDGE_SYMBOL = Symbol.for('moumantai.dshSessionBridge')

export interface DshBridgedQuestionOption {
  label: string
  description?: string
}

export interface DshBridgedInteraction {
  interaction_key: string
  session_id: string
  kind: 'question' | 'approval'
  title: string
  prompt: string
  options: DshBridgedQuestionOption[]
  call_id?: string
  question_id?: string
  tool_name?: string
  risk_level: 'low' | 'medium' | 'high'
  created_at: string
  source: 'live-waterfall' | 'continued-projection'
}

export interface DshBridgedStep {
  tool: string
  detail: string
  status: 'done' | 'running' | 'error'
}

export interface DshBridgedTurn {
  role: 'user' | 'agent'
  text: string
  at: string
}

export interface DshBridgedSession {
  session_id: string
  title: string
  repo_name: string
  cwd: string
  status: 'waiting_question' | 'waiting_approval' | 'running' | 'done' | 'idle'
  summary: string
  last_tool: string
  recent_steps: DshBridgedStep[]
  turns: DshBridgedTurn[]
  last_assistant_note: string | null
  last_activity_at: string
  interactions: DshBridgedInteraction[]
}

export interface DshSessionBridge {
  readonly available: boolean
  listSessions(): Promise<DshBridgedSession[]>
  answerQuestion(opts: {
    interactionKey: string
    sessionId: string
    answer: string
    custom?: string
    callId?: string
    questionId?: string
  }): Promise<{ ok: boolean; message: string }>
  decideApproval(opts: {
    interactionKey: string
    sessionId: string
    allow: boolean
    reason?: string
  }): Promise<{ ok: boolean; message: string }>
  sendFollowUp(opts: {
    sessionId: string
    prompt: string
    mode?: 'queue' | 'steer'
  }): Promise<{ ok: boolean; message: string }>
  cancelSession(opts: {
    sessionId: string
  }): Promise<{ ok: boolean; message: string }>
}

export function getDshSessionBridge(): DshSessionBridge | undefined {
  const bag = globalThis as Record<PropertyKey, unknown>
  const candidate = bag[DSH_SESSION_BRIDGE_SYMBOL]
  if (
    candidate &&
    typeof candidate === 'object' &&
    'available' in candidate &&
    (candidate as DshSessionBridge).available === true
  ) {
    return candidate as DshSessionBridge
  }
  return undefined
}
