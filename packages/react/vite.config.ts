import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const coreSrc = fileURLToPath(new URL('../core/src/index.ts', import.meta.url))
const coreStyles = fileURLToPath(new URL('../core/src/styles/', import.meta.url))

export default defineConfig({
  plugins: [react()],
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
      fileName: 'wavekit-react',
      cssFileName: 'wavekit-react',
    },
    rollupOptions: {
      // React and core JS are dependencies (deduped by the app's bundler); core CSS is inlined.
      external: ['react', 'react-dom', 'react/jsx-runtime', /^@wavekit\/core$/],
    },
    sourcemap: true,
    cssMinify: 'esbuild', // lightningcss (vite's default) collapses `-webkit-backdrop-filter` + `backdrop-filter` into one declaration — the frosted families must ship BOTH
  },
})
