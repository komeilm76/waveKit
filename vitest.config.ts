import { defineConfig } from 'vitest/config'

/**
 * One Vitest run for the whole monorepo. Each package is a "project" with its own environment:
 *  - core: pure TypeScript → fast `node` environment
 *  - vue:  components → `jsdom` + @vue/test-utils (configured in packages/vue/vitest.config.ts)
 *  - react: components → `jsdom` + @testing-library/react
 *  - parity: renders Vue and React side by side and asserts identical DOM (class, ARIA, structure)
 *  - repo: cross-package guards (e.g. every CSS token that is used is also defined)
 */
export default defineConfig({
  test: {
    projects: [
      'packages/core',
      'packages/vue',
      'packages/cli',
      'packages/nuxt',
      'packages/react',
      'test/parity',
      { test: { name: 'repo', environment: 'node', include: ['test/**/*.test.ts'], exclude: ['test/parity/**'] } },
    ],
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.{ts,tsx,vue}'],
      exclude: ['**/*.stories.ts', '**/*.stories.tsx', '**/index.ts', '**/*.d.ts'],
      reporter: ['text-summary', 'html'],
    },
  },
})
