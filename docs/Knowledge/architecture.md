# Architecture

## 1. Monorepo layout
```
waveKit/
├─ packages/
│  ├─ core/            @wavekit/core: framework-agnostic (no Vue/React/Angular imports)
│  │  ├─ src/utils     math, env detection (isBrowser, canHover, supportsSvgBackdropFilter, uid)
│  │  ├─ src/motion    spring physics, springToCss, motion tokens
│  │  ├─ src/tokens    OKLCH colour, tonal palettes, scales, theme → CSS
│  │  ├─ src/glass     Liquid Glass displacement and specular maps
│  │  ├─ src/dom       ripple, tilt, focus trap (stacked), scroll lock (ref-counted), position, gestures, virtual lists
│  │  ├─ src/date      PlainDate, calendar grid, typed-date parsing, date-grid keys, time + clock dial maths
│  │  ├─ src/data      table sort / filter / paginate, pagination item lists
│  │  ├─ src/forms     validation rules, async validation, error-timing policy
│  │  ├─ src/files     accept matching, file validation, byte formatting
│  │  ├─ src/styles    tokens.css (generated), base, motion, interaction (cascade layers)
│  │  └─ scripts/      generate-tokens-css.ts
│  └─ vue/             @wavekit/vue: thin Vue 3 adapter
│     ├─ src/components   W* components (SFC + types.ts + *.stories.ts); CSS lives in core
│     ├─ src/composables  useMediaQuery, useReducedMotion, useColorMode, useWindowSizeClass,
│     │                   usePointerModality, useSpring, useRipple, useTilt, useVirtualList, useForm …
│     ├─ src/directives   v-ripple
│     ├─ src/context.ts   WaveKitConfig + injection key
│     ├─ src/plugin.ts    createWaveKit()
│     ├─ test/            Vitest + @vue/test-utils (+ story smoke tests)
│     └─ .storybook/      Storybook 11 (vue3-vite, docs, a11y)
├─ test/               repo-level guards (token usage)
├─ docs/Knowledge/     this knowledge base
└─ docs/ROADMAP.md
```

## 2. The core/adapter split (how React and Angular will plug in)
| Concern | Lives in core | Adapter does |
|---|---|---|
| Tokens, colour, springs, glass maps | ✅ pure functions | – |
| CSS (tokens, motion utilities, ripple) | ✅ plain CSS | Imports it |
| DOM behaviours (ripple, tilt, focus trap, scroll lock) | ✅ `attachX(el, opts) → detach()` | Calls on mount, detaches on unmount |
| Component CSS | `core/styles/components/<name>.css` (global, layered, `wk-` BEM classes), dependency-ordered in `index.css`; SFCs contain no `<style>` (enforced by `test/styles-structure.test.ts`) | **Done in v0.3**: React and Angular will ship identical CSS |
| Motion engine | `core/motion` (controller, bindings, stagger, FLIP, shared layout, scroll, text, number) + `core/dom/interaction.ts` | Adapters only wrap `createMotionBinding`; see [Motion engine & effects](./motion-engine-and-effects.md) |
| Data and forms logic | `core/date`, `core/data`, `core/forms`, `core/files`: parsing, calendar grid, keyboard targets, sorting, validation and error timing, all pure functions | Adapters wire events and state; see [Data and forms](./data-and-forms.md) |
| State and ARIA wiring | – | Framework-idiomatic (Vue: `defineModel`, React: hooks, Angular: signals) |

Because components use **global BEM classes** (`wk-button`, `wk-button--tonal`) and **CSS variables** rather than scoped styles, the visual layer is already framework-neutral.

## 3. Vue adapter conventions
- `<script setup lang="ts">`, `defineModel` for v-model, typed `defineSlots`, `defineOptions({ name })`.
- **Native elements first** (`<button>`, `<input>`); ARIA only when no native element exists.
- `useId()` for SSR-stable IDs. Module-scope state that must be unique per page uses `Symbol`s (see lessons).
- No `window` or `document` access at module scope without a guard (SSR-safe).
- Attributes fall through to the most useful element (`inheritAttrs: false` + `v-bind="$attrs"` on the input in WTextField and on the panel in WDialog).
- Each component has a `*.stories.ts` (docs + playground) and tests in `test/components`.

## 4. Build and quality pipeline
| Command | What it does |
|---|---|
| `npm test` | Vitest projects: `core` (node), `vue` (jsdom), `repo` (node guards) |
| `npm run typecheck` | `tsc` (core) and `vue-tsc --strictTemplates` (vue, incl. tests and stories) |
| `npm run build` | core: `tsc` → `dist`; vue: Vite library build (ES, `vue` and `@wavekit/core` external, CSS bundled) + `vue-tsc` declarations |
| `npm run storybook` | Storybook dev on :6006 |
| `npm run build-storybook` | Static Storybook |
| `npm run tokens -w @wavekit/core` | Regenerate `tokens.css` from TS |

Bundle at v0.1: `wavekit-vue.js` is 53.5 kB (15.9 kB gzip) for 14 components; `wavekit-vue.css` is 69.9 kB (12.3 kB gzip), including all tokens and motion utilities.
Bundle during v0.2 (25 components): `wavekit-vue.js` is 93.2 kB (25.4 kB gzip); `wavekit-vue.css` is 94.9 kB (15.7 kB gzip). Components are individually importable, so apps tree-shake what they don't use; the CSS is one file (per-component CSS splitting is planned with the move of styles into core, v0.3).

Shared field chrome (filled/outlined container, floating label, support text) lives in `packages/vue/src/styles/field.css`, used by both `WTextField` and `WSelect`.
