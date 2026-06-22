/**
 * Viewport text utilities: hashing, tail-line extraction, output-rate window.
 *
 * Pure functions; no I/O. The refresh task module owns the in-memory
 * `outputRateWindow` Map (per-pane sample buffer) and calls `recordSample`
 * once per poll, then reads `computeRate` for the upsert value.
 */

import { createHash } from 'node:crypto'

/** Per-pane viewport storage cap. ~5KB ≈ 50 lines of typical terminal output. */
export const MAX_VIEWPORT_BYTES = 5120

/** Truncate to the last {@link MAX_VIEWPORT_BYTES} bytes. `dump-screen` returns
 *  only the visible viewport (not scrollback), so most panes are well under cap. */
export function capViewport(text: string): string {
  if (text.length <= MAX_VIEWPORT_BYTES) return text
  return text.slice(text.length - MAX_VIEWPORT_BYTES)
}

/** SHA-256 over the (capped) viewport. Used to detect "did the screen change?" */
export function hashViewport(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

/**
 * Last non-blank line of the viewport. Used as the tile preview ("Compiling
 * tokio v1.35.1"). Returns '' for an entirely blank buffer.
 *
 * Carriage-return progress bars (`\r` overwrites) are already collapsed by
 * zellij's rendered output, so we don't strip them here.
 */
export function extractTailLine(text: string): string {
  if (!text) return ''
  const lines = text.split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    const trimmed = lines[i]!.trimEnd()
    if (trimmed.length > 0) return trimmed
  }
  return ''
}

/** Count visible lines (split on '\n', drop trailing empties). */
export function countLines(text: string): number {
  if (!text) return 0
  let n = text.split('\n').length
  // Trailing newline → one extra empty element; subtract.
  if (text.endsWith('\n')) n -= 1
  return n
}

// --- Output rate (rolling 60s window) --------------------------------------

const RATE_WINDOW_SECONDS = 60

export interface RateSample {
  /** Unix seconds at sample time. */
  t: number
  /** Cumulative line count observed at that time. */
  lines: number
}

export interface RateWindow {
  samples: RateSample[]
}

/** Initial empty window — used when a pane is first observed. */
export function emptyRateWindow(): RateWindow {
  return { samples: [] }
}

/** Append a sample and drop entries older than 60s. Mutates in place. */
export function recordSample(window: RateWindow, nowSec: number, lines: number): void {
  window.samples.push({ t: nowSec, lines })
  const cutoff = nowSec - RATE_WINDOW_SECONDS
  while (window.samples.length > 0 && window.samples[0]!.t < cutoff) {
    window.samples.shift()
  }
}

/**
 * Lines/minute from the rolling window: `(latest - oldest) * 60 / span`.
 * Returns 0 when fewer than 2 samples, span < 5s (avoids spike noise), or
 * delta ≤ 0 (viewport scrolled past prior content).
 */
export function computeRate(window: RateWindow): number {
  const n = window.samples.length
  if (n < 2) return 0
  const first = window.samples[0]!
  const last = window.samples[n - 1]!
  const span = last.t - first.t
  if (span < 5) return 0
  const delta = last.lines - first.lines
  if (delta <= 0) return 0
  return Math.round((delta * 60) / span)
}
