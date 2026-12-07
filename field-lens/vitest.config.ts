import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const appDir = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  root: appDir,
  test: {
    include: ['tests/**/*.test.ts'],
  },
})
