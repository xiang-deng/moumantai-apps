import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { LENS_MODES, MODE_META } from '../context.ts'

export default defineTool({
  name: 'set_mode',
  description:
    "Switch Field Lens active mode ('auto' | 'compare' | 'scan' | 'remember') in app context so the HUD and agent agree on how to evaluate the next capture.",
  invocation: { model: true, ui: 'direct' },
  input: z.object({
    mode: z
      .enum(LENS_MODES)
      .describe(
        "Lens mode: 'auto' (auto-detect intent), 'compare' (judge options), 'scan' (extract barcode/receipt/label/todos), or 'remember' (pin/store visual memory)",
      ),
  }),
  execute: async (ctx, args) => {
    await ctx.setContext('active_mode', args.mode)
    return {
      result: {
        success: true,
        active_mode: args.mode,
        label: MODE_META[args.mode].label,
        hint: MODE_META[args.mode].hint,
      },
    }
  },
})
