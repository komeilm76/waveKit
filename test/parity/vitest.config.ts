import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import vue from '@vitejs/plugin-vue'
import { defineProject } from 'vitest/config'

const coreSrc = fileURLToPath(new URL('../../packages/core/src/index.ts', import.meta.url))

/**
 * Cross-framework parity: Vue and React adapters rendered in the same jsdom with the same inputs
 * must produce the same DOM (classes, ARIA, structure, CSS variables), so they share one stylesheet
 * and one accessibility contract.
 */
export default defineProject({
  plugins: [vue(), react({ include: /\.tsx$/ })],
  resolve: {
    alias: [
      { find: /^@wavekit\/core$/, replacement: coreSrc },
      { find: /^vue$/, replacement: 'vue/dist/vue.esm-bundler.js' },
    ],
  },
  test: {
    name: 'parity',
    environment: 'jsdom',
    include: ['**/*.test.{ts,tsx}'],
    setupFiles: ['./setup.ts'],
    css: false,
  },
})
