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
│  └─ react/           @wavekit/react: React 19 adapter (same DOM, same CSS as vue)
│     ├─ src/components   W*.tsx (21 so far); props mirror the Vue API (section 3 of the React doc)
│     ├─ src/hooks        useMediaQuery, useReducedMotion, useColorMode, useWindowSizeClass,
│     │                   usePointerModality, useRipple, useTilt, useThemeScope
│     ├─ src/internal     CssTransition/SwitchTransition (Vue <Transition> protocol), Portal,
│     │                   useControllable, cx, merged refs, event chaining, SSR-safe effects
│     ├─ src/stories      Storybook 11 (react-vite), same toolbar and viewports as Vue (:6007)
│     └─ test/            Vitest + Testing Library (behaviour, StrictMode, SSR in node)
├─ test/               repo-level guards (token usage), shared jsdom support
│  └─ parity/          cross-framework parity: Vue DOM ≡ React DOM for every contract case
├─ docs/Knowledge/     this knowledge base
└─ docs/ROADMAP.md
```

## 2. The core/adapter split (React is plugged in; Angular is next)
| Concern | Lives in core | Adapter does |
|---|---|---|
| Tokens, colour, springs, glass maps | ✅ pure functions | – |
| CSS (tokens, motion utilities, ripple) | ✅ plain CSS | Imports it |
| DOM behaviours (ripple, tilt, focus trap, scroll lock) | ✅ `attachX(el, opts) → detach()` | Calls on mount, detaches on unmount |
| Component CSS | `core/styles/components/<name>.css` (global, layered, `wk-` BEM classes), dependency-ordered in `index.css`; SFCs contain no `<style>` (enforced by `test/styles-structure.test.ts`) | **Done in v0.3**: React and Angular will ship identical CSS |
| Motion engine | `core/motion` (controller, bindings, stagger, FLIP, shared layout, scroll, text, number) + `core/dom/interaction.ts` | Adapters only wrap `createMotionBinding`; see [Motion engine & effects](./motion-engine-and-effects.md) |
| Data and forms logic | `core/date`, `core/data`, `core/forms`, `core/files`: parsing, calendar grid, keyboard targets, sorting, validation and error timing, all pure functions | Adapters wire events and state; see [Data and forms](./data-and-forms.md) |
| Config resolution (theme, motion, presets, precedence) | ✅ `core/config` (moved from Vue in v1.0) | Provider components call it and expose the result through context |
| State and ARIA wiring | – | Framework-idiomatic (Vue: `defineModel`, React: hooks, Angular: signals) |

**Parity is tested, not assumed:** `test/parity` renders every contract case in both adapters and
compares the normalised DOM. See [React adapter & parity](./react-adapter-and-parity.md).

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
| `npm test` | Vitest projects: `core` (node), `vue` (jsdom), `react` (jsdom + node SSR), `parity` (Vue ≡ React DOM), `cli`, `nuxt`, `repo` (node guards) |
| `npm run typecheck` | `tsc` (core, react, cli, nuxt) and `vue-tsc --strictTemplates` (vue, incl. tests and stories) |
| `npm run build` | core: `tsc` → `dist`; vue: Vite library build (ES, `vue` and `@wavekit/core` external, CSS bundled) + `vue-tsc` declarations |
| `npm run storybook` / `npm run storybook:react` | Storybook dev on :6006 (Vue) / :6007 (React) |
| `npm run build-storybook` | Static Storybook |
| `npm run tokens -w @wavekit/core` | Regenerate `tokens.css` from TS |

Bundle at v0.1: `wavekit-vue.js` is 53.5 kB (15.9 kB gzip) for 14 components; `wavekit-vue.css` is 69.9 kB (12.3 kB gzip), including all tokens and motion utilities.
Bundle during v0.2 (25 components): `wavekit-vue.js` is 93.2 kB (25.4 kB gzip); `wavekit-vue.css` is 94.9 kB (15.7 kB gzip). Components are individually importable, so apps tree-shake what they don't use; the CSS is one file (per-component CSS splitting is planned with the move of styles into core, v0.3).

Shared field chrome (filled/outlined container, floating label, support text) lives in `packages/core/src/styles/components/field.css` (moved from the Vue package in v1.0), used by both `WTextField` and `WSelect` in every adapter. `icon-slot.css` (imported first) is the single contract for app-provided icons in every component slot: any nested SVG is sized to the slot's `--wk-icon-size` and centred, at zero specificity.
