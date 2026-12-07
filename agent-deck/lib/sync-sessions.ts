/**
 * Unified synchronization engine (v0.6) shared by `refresh-tasks/refresh-sessions.ts`
 * and `tools/refresh-sessions.ts`.
 *
 * Merges two real sources into SQLite without clobbering `sim:*` demo rows:
 *   1. DSH-native in-process bridge (`@moumantai/dsh-companion` `DshSessionBridge`)
 *   2. Claude Code local JSONL transcripts + file-IPC hooks (`PreToolUse:AskUserQuestion`,
 *      `PermissionRequest`, `Stop`, `Notification`)
 */

import crypto from 'node:crypto'
import fs from 'node:fs'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { eq } from 'drizzle-orm'

import type { ResolvedAgentDeckPaths } from '../config.ts'
import { agent_sessions, pending_interactions } from '../schema.ts'
import { discoverClaudeSessions, type DiscoveredInteraction, type DiscoveredSession } from './discover-sessions.ts'
import { getDshSessionBridge } from './dsh-bridge.ts'
import { pendingPathForDecision } from './ipc.ts'
import { ellipsize, type SessionStatus } from './risk.ts'

export interface SyncAgentDeckOptions {
  db: BetterSQLite3Database
  paths: ResolvedAgentDeckPaths
  nowMs?: number
}

export interface SyncAgentDeckResult {
  sessions_synced: number
  interactions_discovered: number
  pending_total: number
  active_sessions: number
  dsh_connected: boolean
  next_run: string
  fingerprint: string
}

const STALE_IPC_EXPIRE_MS = 10 * 60 * 1000

export async function syncAgentDeck(opts: SyncAgentDeckOptions): Promise<SyncAgentDeckResult> {
  const nowMs = opts.nowMs ?? Date.now()
  const nowIso = new Date(nowMs).toISOString()

  const allSessions: DiscoveredSession[] = []
  const allInteractions: DiscoveredInteraction[] = []

  // 1. Pull live DSH coding sessions if running inside DSH Desktop / Web
  const dshBridge = getDshSessionBridge()
  let dshConnected = false
  if (dshBridge) {
    try {
      const dshSessions = await dshBridge.listSessions()
      dshConnected = true
      for (const ds of dshSessions) {
        const sessionKey = `dsh:${ds.session_id}`
        allSessions.push({
          session_key: sessionKey,
          provider: 'dsh',
          repo_name: ds.repo_name,
          cwd: ds.cwd,
          branch: '',
          status: ds.status,
          summary: ds.summary,
          last_tool: ds.last_tool,
          recent_steps: ds.recent_steps,
          turns: ds.turns,
          last_assistant_note: ds.last_assistant_note,
          last_activity_at: ds.last_activity_at,
        })
        for (const ix of ds.interactions) {
          allInteractions.push({
            interaction_key: ix.interaction_key,
            session_key: sessionKey,
            provider: 'dsh',
            repo_name: ds.repo_name,
            cwd: ds.cwd,
            branch: '',
            kind: ix.kind,
            title: ix.title,
            prompt: ix.prompt,
            options: ix.options,
            ...(ix.call_id ? { call_id: ix.call_id } : {}),
            ...(ix.question_id ? { question_id: ix.question_id } : {}),
            tool_name: ix.tool_name ?? (ix.kind === 'question' ? 'ask_user_question' : 'tool'),
            risk_level: ix.risk_level,
            created_at: ix.created_at,
          })
        }
      }
    } catch {
      // Non-fatal: fall back cleanly to Claude Code discovery
    }
  }

  // 2. Pull local Claude Code sessions + IPC hooks
  const claudeSnap = discoverClaudeSessions(opts.paths, nowMs)
  allSessions.push(...claudeSnap.sessions)
  allInteractions.push(...claudeSnap.interactions)

  const existingInteractions = opts.db.select().from(pending_interactions).all()
  const interactionByKey = new Map(existingInteractions.map((i) => [i.interaction_key, i]))
  const existingSessions = opts.db.select().from(agent_sessions).all()
  const sessionByKey = new Map(existingSessions.map((s) => [s.session_key, s]))

  let interactionsDiscovered = 0
  let sessionsSynced = 0

  // 3. Upsert discovered pending interactions (Questions & Approvals)
  const activeRealKeys = new Set<string>()
  for (const ix of allInteractions) {
    activeRealKeys.add(ix.interaction_key)
    const prior = interactionByKey.get(ix.interaction_key)
    const optionsJson = ix.options.length > 0 ? JSON.stringify(ix.options) : null

    if (!prior) {
      opts.db
        .insert(pending_interactions)
        .values({
          interaction_key: ix.interaction_key,
          session_key: ix.session_key,
          provider: ix.provider,
          repo_name: ix.repo_name,
          kind: ix.kind,
          title: ix.title,
          prompt: ix.prompt,
          options_json: optionsJson,
          call_id: ix.call_id ?? null,
          question_id: ix.question_id ?? null,
          tool_name: ix.tool_name,
          risk_level: ix.risk_level,
          status: 'pending',
          response_text: '',
          ipc_file: ix.ipc_file ?? null,
          decided_at: null,
        })
        .run()
      interactionsDiscovered++
    }

    const stillPending = !prior || prior.status === 'pending'
    const waitingStatus: SessionStatus = ix.kind === 'question' ? 'waiting_question' : 'waiting_approval'
    const priorSession = sessionByKey.get(ix.session_key)
    if (!priorSession) {
      opts.db
        .insert(agent_sessions)
        .values({
          session_key: ix.session_key,
          provider: ix.provider,
          repo_name: ix.repo_name,
          cwd: ix.cwd,
          branch: ix.branch,
          status: stillPending ? waitingStatus : 'running',
          summary: ellipsize(ix.prompt, 84),
          last_tool: ix.tool_name,
          last_activity_at: ix.created_at,
        })
        .run()
      sessionsSynced++
    } else if (stillPending && priorSession.status !== waitingStatus) {
      opts.db
        .update(agent_sessions)
        .set({
          status: waitingStatus,
          last_tool: ix.tool_name,
          summary: ellipsize(ix.prompt, 84),
          last_activity_at: ix.created_at,
        })
        .where(eq(agent_sessions.session_key, ix.session_key))
        .run()
    }
  }

  // 4. Expire stale real interactions answered on Desktop/CLI (never touch `sim:*`)
  for (const row of existingInteractions) {
    if (row.status !== 'pending') continue
    if (row.interaction_key.startsWith('sim:')) continue
    if (activeRealKeys.has(row.interaction_key)) continue

    if (row.interaction_key.startsWith('dsh:') && dshConnected) {
      opts.db
        .update(pending_interactions)
        .set({
          status: 'expired',
          response_text: 'Resolved in DSH',
          decided_at: nowIso,
        })
        .where(eq(pending_interactions.id, row.id))
        .run()
      continue
    }

    if (row.interaction_key.startsWith('ipc:')) {
      const pendingFile = row.ipc_file ? pendingPathForDecision(row.ipc_file) : undefined
      const pendingExists = pendingFile ? fs.existsSync(pendingFile) : false
      const ageMs = nowMs - Date.parse(row.createdAt)
      if (!pendingExists && (Number.isNaN(ageMs) || ageMs > STALE_IPC_EXPIRE_MS || ageMs > 5000)) {
        opts.db
          .update(pending_interactions)
          .set({
            status: 'expired',
            response_text: 'Closed or timed out on host',
            decided_at: nowIso,
          })
          .where(eq(pending_interactions.id, row.id))
          .run()
      }
    }
  }

  const currentPending = opts.db
    .select()
    .from(pending_interactions)
    .where(eq(pending_interactions.status, 'pending'))
    .all()
  const pendingKindBySession = new Map<string, 'question' | 'approval'>()
  for (const p of currentPending) {
    const prev = pendingKindBySession.get(p.session_key)
    if (!prev || p.kind === 'question') {
      pendingKindBySession.set(p.session_key, p.kind === 'question' ? 'question' : 'approval')
    }
  }

  // 5. Merge discovered DSH & Claude sessions
  const refreshedMap = new Map(
    opts.db.select().from(agent_sessions).all().map((s) => [s.session_key, s]),
  )

  for (const s of allSessions) {
    const prior = refreshedMap.get(s.session_key)
    const pendingKind = pendingKindBySession.get(s.session_key)
    const nextStatus: SessionStatus =
      pendingKind === 'question'
        ? 'waiting_question'
        : pendingKind === 'approval'
          ? 'waiting_approval'
          : s.status
    const stepsJson = s.recent_steps.length > 0 ? JSON.stringify(s.recent_steps) : null
    const turnsJson = s.turns.length > 0 ? JSON.stringify(s.turns) : null

    if (!prior) {
      opts.db
        .insert(agent_sessions)
        .values({
          session_key: s.session_key,
          provider: s.provider,
          repo_name: s.repo_name,
          cwd: s.cwd,
          branch: s.branch,
          status: nextStatus,
          summary: s.summary,
          last_tool: s.last_tool,
          recent_steps_json: stepsJson,
          turns_json: turnsJson,
          last_assistant_note: s.last_assistant_note,
          last_activity_at: s.last_activity_at,
        })
        .run()
      sessionsSynced++
    } else {
      const priorTs = Date.parse(prior.last_activity_at)
      const incomingTs = Date.parse(s.last_activity_at)
      const preserveDone =
        prior.status === 'done' &&
        nextStatus === 'idle' &&
        Number.isFinite(priorTs) &&
        Number.isFinite(incomingTs) &&
        incomingTs <= priorTs + 1000

      opts.db
        .update(agent_sessions)
        .set({
          repo_name: s.repo_name || prior.repo_name,
          cwd: s.cwd || prior.cwd,
          branch: s.branch || prior.branch,
          status: preserveDone ? 'done' : nextStatus,
          summary: pendingKind ? prior.summary : s.summary || prior.summary,
          last_tool: s.last_tool || prior.last_tool,
          recent_steps_json: stepsJson ?? prior.recent_steps_json,
          turns_json: turnsJson ?? prior.turns_json,
          last_assistant_note: s.last_assistant_note ?? prior.last_assistant_note,
          last_activity_at:
            Number.isFinite(incomingTs) && (!Number.isFinite(priorTs) || incomingTs > priorTs)
              ? s.last_activity_at
              : prior.last_activity_at,
        })
        .where(eq(agent_sessions.session_key, s.session_key))
        .run()
      sessionsSynced++
    }
  }

  // 6. Apply Claude Code IPC events (Stop -> done, Notification -> idle)
  const latestMap = new Map(
    opts.db.select().from(agent_sessions).all().map((s) => [s.session_key, s]),
  )
  for (const ev of claudeSnap.events) {
    const prior = latestMap.get(ev.session_key)
    const pendingKind = pendingKindBySession.get(ev.session_key)
    const eventStatus: SessionStatus =
      pendingKind === 'question'
        ? 'waiting_question'
        : pendingKind === 'approval'
          ? 'waiting_approval'
          : ev.event === 'Stop'
            ? 'done'
            : 'idle'

    if (!prior) {
      opts.db
        .insert(agent_sessions)
        .values({
          session_key: ev.session_key,
          provider: ev.provider,
          repo_name: ev.repo_name,
          cwd: ev.cwd,
          branch: ev.branch,
          status: eventStatus,
          summary: ev.message,
          last_tool: ev.event,
          last_activity_at: ev.timestamp,
        })
        .run()
      sessionsSynced++
    } else if (!pendingKind) {
      const priorTs = Date.parse(prior.last_activity_at)
      const evTs = Date.parse(ev.timestamp)
      if (!Number.isFinite(priorTs) || (Number.isFinite(evTs) && evTs >= priorTs)) {
        opts.db
          .update(agent_sessions)
          .set({
            status: eventStatus,
            summary: ev.message || prior.summary,
            last_activity_at: ev.timestamp,
          })
          .where(eq(agent_sessions.session_key, ev.session_key))
          .run()
      }
    }
  }

  // 7. Compute adaptive cadence & deterministic fingerprint
  const finalPending = opts.db
    .select()
    .from(pending_interactions)
    .where(eq(pending_interactions.status, 'pending'))
    .all()
  const finalSessions = opts.db.select().from(agent_sessions).all()

  const activeCount = finalSessions.filter(
    (s) =>
      s.status === 'running' ||
      s.status === 'waiting_question' ||
      s.status === 'waiting_approval',
  ).length

  const fingerprintSeed = JSON.stringify({
    pending: finalPending.map((p) => `${p.id}:${p.status}:${p.kind}:${p.prompt}`),
    sessions: finalSessions.map((s) => `${s.session_key}:${s.status}:${s.summary}:${s.last_activity_at}`),
  })
  const fingerprint = crypto.createHash('sha1').update(fingerprintSeed).digest('hex').slice(0, 16)

  return {
    sessions_synced: sessionsSynced,
    interactions_discovered: interactionsDiscovered,
    pending_total: finalPending.length,
    active_sessions: activeCount,
    dsh_connected: dshConnected,
    next_run: finalPending.length > 0 || activeCount > 0 ? '2s' : '15s',
    fingerprint,
  }
}
