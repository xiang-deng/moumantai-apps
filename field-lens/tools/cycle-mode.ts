import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { LENS_MODES, MODE_META, normalizeMode, type LensMode } from '../context.ts'

export default defineTool({
  name: 'cycle_mode',
  description:
    "Cycle Field Lens active mode in app context ('auto' -> 'compare' -> 'scan' -> 'remember' -> 'auto') for one-tap switching on Watch and Rokid Glasses.",
  invocation: { model: true, ui: 'direct' },
  input: z.object({}),
  execute: async (ctx) => {
    const current = normalizeMode(ctx.context['active_mode'])
    const idx = LENS_MODES.indexOf(current)
    const next: LensMode = LENS_MODES[(idx + 1) % LENS_MODES.length] ?? 'auto'
    await ctx.setContext('active_mode', next)
    return {
      result: {
        success: true,
        previous_mode: current,
        active_mode: next,
        label: MODE_META[next].label,
        hint: MODE_META[next].hint,
      },
    }
  },
})
