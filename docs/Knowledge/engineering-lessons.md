# Engineering Lessons (things we learned the hard way)

Each entry gives the **symptom**, the **cause** and the **fix**, so nobody loses time on it again.

## Colour and tokens
### Dark surfaces came out pure black
- **Symptom:** the dark `surface` was `#010101`.
- **Cause:** M3 tones were mapped linearly to OKLab L (`L = tone/100`). M3 tones are **CIELAB L\***, and L\* 6 is not OKLab L 0.06.
- **Fix:** `toneToOklabL()` converts L\* → relative luminance → OKLab L. Never revert this.

### `--wk-duration-medium2` was undefined
- **Symptom:** a CSS var was missing; a test caught it.
- **Cause:** the kebab-case helper inserted hyphens before digits (`medium-2`).
- **Fix:** the regex `/([a-z0-9])([A-Z])/g`, which only splits before capitals. Names are `--wk-duration-medium2` and `--wk-duration-extra-long1`.
- **Prevention:** `test/tokens-usage.test.ts` fails if any `var(--wk-*)` is used but never defined.

## Liquid Glass
### Refraction was half as strong as computed
- **Cause:** per the SVG spec, `feDisplacementMap` shifts by `scale × (C − 0.5)`, so a full channel equals `scale/2`.
- **Fix:** `scale = 2 × maxDisplacement`.
- **Also:** `color-interpolation-filters="sRGB"` is mandatory; in linearRGB, the value 128 is not neutral.

## Accessibility and focus
### Two open dialogs crashed with "Maximum call stack size exceeded"
- **Cause:** each focus trap pulled focus back into its own container on `focusin`, so the two traps ping-ponged forever.
- **Fix:** `createFocusTrap` keeps a module-level **trap stack**. Only the top trap reacts; deactivating resumes the trap below. A regression test covers it.

### Esc closed *both* stacked dialogs
- **Cause:** the dialog stack used `useId()`. IDs are unique per *app*, and two Vue apps on one page (as in tests, micro-frontends or widgets) produce the same ID.
- **Fix:** stack identity uses a per-instance `Symbol`; `useId` is used only for ARIA ID references.

### Checkbox `indeterminate` was never applied
- **Cause:** `watchEffect` runs *before* mount by default, so the template ref was still `null`.
- **Fix:** `{ flush: 'post' }`. `indeterminate` is a DOM property, not an attribute; it must be set imperatively.

### Nested `WThemeProvider` ignored its own `reducedMotion`
- **Cause:** `useReducedMotion()` injected the *parent* config, because `provide` does not affect `inject` in the same component.
- **Fix:** `useReducedMotion(config?)` accepts the config explicitly.

## Vue and TypeScript
- **Only one `<script setup>` per SFC.** Shared module-level state (dialog stack, pointer tracker) goes in a plain `<script>` block next to it.
- **vue-tsc `strictTemplates` rejects `data-*` attributes** on native elements. Fix: `vueCompilerOptions.dataAttributes: ["data-*"]` in `tsconfig.json`.
- **Globals are not available in templates** (`clearTimeout` and similar). Wrap them in a function in `<script setup>`.
- **Self-referencing test helpers** (`const w = mount(..., { 'onUpdate:modelValue': v => w.setProps(...) })`) need an explicit `VueWrapper<...>` type annotation and an explicit `void` return.

## Testing (Vitest 5 + jsdom)
- **`afterEach` hooks run in reverse registration order** (stack). Do not rely on `enableAutoUnmount` running before your own `afterEach` assertions; unmount explicitly.
- **Wiping `document.body.innerHTML` does not unmount Vue apps.** Teleported dialogs keep their scroll locks and listeners. Always `wrapper.unmount()`.
- **`@vue/test-utils` stubs `<Transition>` and `<TransitionGroup>`** by default. Pass `global.stubs: { transition: false, 'transition-group': false }` to test real output.
- **Storybook string templates need the compiler build of Vue** in tests: alias `vue` → `vue/dist/vue.esm-bundler.js` in the Vue Vitest config.
- **`import.meta.url` is not a `file:` URL inside jsdom tests.** File-system tests belong in a node-environment project (the root `repo` project).
- **jsdom serialises `aspect-ratio: 1.5` as `1.5 / 1`**, and real browsers do the same.
- **A hanging test run** usually means an infinite focus or event loop. Run files individually with `timeout` to find it.

## Storybook 11
- `--no-open` was **removed** (opening a browser is now opt-in with `--open`).
- Builder docgen is **deprecated**; the docgen server (`features.docgenServer`) is the default when TypeScript is available. Don't configure `docgen`.
- Use `defineMain` from `@storybook/vue3-vite/node`. `Meta`, `StoryObj`, `Preview` and `composeStories` come from `@storybook/vue3-vite`.
- `vite.config.ts` in library mode leaks into Storybook. Delete `build.lib` and `rollupOptions.external` in `viteFinal`.
- `--host 0.0.0.0` makes Storybook warn that it is reachable on the network. That's fine for a dev sandbox; restrict `core.allowedHosts` in shared environments.
- **Stories double as tests:** `composeStories` plus mount renders all stories in Vitest and fails on any Vue warning.

## Build
- Externalise `@wavekit/core` (JS) in the Vue library build; it is a dependency, so bundling it would duplicate it in apps. The core CSS is still inlined into `wavekit-vue.css` for one-line setup. This cut the JS from 80 kB to 53.5 kB.
