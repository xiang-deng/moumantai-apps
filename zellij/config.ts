/**
 * Zellij plugin technical config.
 *
 * One knob: `zellij_binary` (defaults to PATH lookup). Override when zellij
 * is installed at a non-standard path (cargo, homebrew, etc.). Set via
 * the host's settings domain for this app.
 */

import { z } from 'zod'

export const config = z.object({
  zellij_binary: z.string().default('zellij').describe(
    'Path to the zellij CLI binary. Defaults to PATH lookup. Override if ' +
    'installed at a non-standard location (e.g. "~/.cargo/bin/zellij" or ' +
    '"/opt/homebrew/bin/zellij").',
  ),
})

export type ZellijConfig = z.infer<typeof config>
