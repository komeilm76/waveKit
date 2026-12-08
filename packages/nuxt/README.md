# @wavekit/nuxt

Nuxt 3.15+ / Nuxt 4 module for WaveKit.

```bash
npm i @wavekit/vue @wavekit/nuxt
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@wavekit/nuxt'],
  wavekit: {
    preset: 'ocean',        // or seeds: { primary: '#e11d48' }, roundness: 1.2, fonts: { sans: 'Inter, sans-serif' }
    theme: 'auto',          // 'light' | 'dark' | 'auto'
    motion: 'expressive',   // 'expressive' | 'standard'
  },
})
```

| Option | Default | What it does |
|---|---|---|
| `components` | `true` | Auto-import every `W*` component, or pass an allow-list of names |
| `composables` / `directives` / `css` / `ripple` | `true` | Auto-import composables, register `v-ripple` / `v-motion` / `v-reveal`, add the stylesheet, enable ripple |
| `theme` | `'auto'` | Colour mode. `auto` leaves it to `prefers-color-scheme` |
| `motion` / `reducedMotion` | `'expressive'` / `'user'` | Motion scheme and reduced-motion policy |
| `colorModeCookie` | `'wk-theme'` | Cookie that pins light/dark during SSR (no flash). Set `false` to disable |
| `preset` / `seeds` / `roundness` / `fonts` | none | Generates a build-time `wavekit/theme.css` after the base CSS (no runtime JS) |

Design your theme visually with `WThemeEditor` (its CLI / Nuxt tab prints this config), or run `npx @wavekit/cli init --framework nuxt`.
