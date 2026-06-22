/**
 * Zellij plugin LLM-visible preferences. Empty — the dashboard is
 * fully data-driven and the agent works from raw pane state via `read_pane`.
 */

import { z } from 'zod'

export const context = z.object({})

export type ZellijContext = z.infer<typeof context>
