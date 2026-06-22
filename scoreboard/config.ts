/**
 * Scoreboard app technical config.
 *
 * Empty: ESPN's unofficial API is keyless. The schema is declared so the
 * framework creates the config slot — adding a field later (e.g. an API key
 * when swapping providers) won't change the on-disk layout.
 */

import { z } from 'zod'

export const config = z.object({})
