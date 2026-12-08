import { fileURLToPath } from 'node:url'
import { defineProject } from 'vitest/config'

export default defineProject({
  resolve: {
    // test against core source — no pre-build needed
    alias: [{ find: /^@wavekit\/core$/, replacement: fileURLToPath(new URL('../core/src/index.ts', import.meta.url)) }],
  },
  test: {
    name: 'nuxt',
    environment: 'node',
    include: ['test/**/*.test.ts'],
  },
})
