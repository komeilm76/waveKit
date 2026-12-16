import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

const coreSrc = fileURLToPath(new URL('../core/src/index.ts', import.meta.url))
const coreStyles = fileURLToPath(new URL('../core/src/styles/', import.meta.url))

export default defineConfig({
  plugins: [vue()],
  resolve: {
    // Work on source during dev / tests / storybook — no pre-build of @wavekit/core needed.
    alias: [
      { find: /^@wavekit\/core\/styles\/(.*)$/, replacement: `${coreStyles}$1` },
      { find: /^@wavekit\/core\/styles\.css$/, replacement: `${coreStyles}index.css` },
      { find: /^@wavekit\/core$/, replacement: coreSrc },
    ],
  },
  server: { host: '0.0.0.0', allowedHosts: true },
  build: {
    lib: {
      entry: fileURLToPath(new URL('./src/index.ts', import.meta.url)),
      formats: ['es'],
      fileName: 'wavekit-vue',
      cssFileName: 'wavekit-vue',
    },
    rollupOptions: {
      // core JS is a dependency (deduped by the app's bundler); its CSS is still inlined.
      external: ['vue', /^@wavekit\/core$/],
    },
    cssMinify: 'esbuild', // lightningcss (vite's default) collapses `-webkit-backdrop-filter` + `backdrop-filter` into one declaration (keeps the last in source order) — the frosted families must ship BOTH
    sourcemap: true,
  },
})
