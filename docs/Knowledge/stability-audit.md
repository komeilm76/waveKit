# Stability Audit (v1.0, before the rest of the React port)

> Goal: make the Vue reference adapter and the shared core **boringly reliable** before more
> components are ported. Everything here is enforced by tests, so the guarantees stay true as the kit grows.

_Last updated: 2026-12-09_

## 1. What is checked automatically

| Gate | File | What it proves | Runs |
|---|---|---|---|
| **Story audit** | `packages/vue/test/audit/stories.audit.test.ts` | For **every** Storybook story (≈160): axe has no violations; there are no broken ID references (`aria-labelledby`, `aria-describedby`, `aria-controls`, `aria-activedescendant`, `for`, `list`…); unmounting leaves no listeners, timers, rAF loops, `<body>` children or `<html>`/`<body>` attribute changes; SSR + hydration emits no mismatch warnings | `npx vitest run --project vue test/audit` |
| **DOM-less SSR audit** | `packages/vue/test/audit/ssr-node.audit.test.ts` | Every story renders with `renderToString` in a real **node** environment (no `window`/`document`) without throwing, without `errorHandler` calls and without warnings | same |
| **Leak-tracker self-test** | `packages/vue/test/audit/leaks.test.ts` | The tracker catches each leak kind and ignores jsdom internals (otherwise a broken tracker would report "all clean") | same |
| **Attribute routing** | `packages/vue/test/components/attrs-reactivity.test.ts` | Wrapper-rooted components send `aria-*`/`data-*`/listeners to the real control and `class`/`style` to the root, **reactively** | vue project |
| **Regressions** | `packages/vue/test/components/stability.test.ts`, `packages/core/test/stability.test.ts` | One test per bug below | vue/core projects |
| **React DOM-less SSR** | `packages/react/test/components/ssr.test.tsx` | Same guarantee for React (it existed already) | react project |

Each story test **fails with the story name and the findings**. A justified exception goes into the
`allow` map at the top of `stories.audit.test.ts`, with a written reason. The map is empty today.

### How the audit works (and the traps we had to avoid)
1. **Stories are the test corpus.** `composeStories()` applies the real `preview.ts` decorators (theme
   provider, toolbars). Every new story is audited for free.
2. **Leak tracking in Vitest + jsdom:** `window === globalThis`, and `addEventListener`,
   `requestAnimationFrame` and `setInterval` are **own, bound properties of `window`**. Patching
   `EventTarget.prototype` alone misses `window.addEventListener`, and calling the prototype method
   with `window` as `this` throws "not a valid instance of EventTarget". Patch both, and call the saved
   bound originals.
3. **jsdom runs its own rAF loop** through an internal Node `setInterval`
   (`scheduleRenderingUpdate` in jsdom's `Window.js`). Ignore intervals whose stack contains
   `/node_modules/jsdom/`, and never clear intervals you didn't create.
4. **Audit helpers must not use rAF** (they would be counted as leaks). `advanceFrames()` uses `setTimeout`.
5. **SSR + teleports:** `renderToString(app, ctx)` puts teleported HTML in `ctx.teleports`. Like Nuxt,
   inject it into the target before hydrating, otherwise every overlay reports a false
   "children mismatch".
6. **jsdom hides server-only crashes.** An SSR test running in jsdom still has `document`, so code
   that touches the DOM during SSR passes there. That is why the separate `// @vitest-environment node`
   audit exists. The Vue test setup only loads the jsdom polyfills when `window` exists.

## 2. Bugs found and fixed

| # | Area | Symptom | Cause | Fix |
|---|---|---|---|---|
| 1 | `usePointerModality` | Window `pointerdown`/`keydown` listeners lived forever (seen through WFileUpload) | Module-level "install once" flag | Ref-counted `acquire`/`release`; `onScopeDispose(release)` |
| 2 | WSwitch, WSlider, WChip (Vue + React) | `aria-label` landed on the `<label>`/wrapper (axe `aria-prohibited-attr`) and the control was unnamed | Default attribute fallthrough targets the root | `inheritAttrs: false`: class/style → root, everything else → control. React: `withHandlers(rest, own)` chains the component's handlers with the user's |
| 3 | WGlassSwitch, WSelect, WDatePicker, WTimePicker | Same class of bug, found by a static sweep | Same | Same pattern. WSelect merges a user `aria-describedby` with its own |
| 4 | WSelect, WCombobox | `aria-controls` pointed at a listbox that wasn't rendered | Always emitted | Emitted only while the popup is open |
| 5 | WCard | Interactive card with action buttons = nested interactive controls (axe) | Root was `role=button`/`<a>` | **Stretched overlay**: a transparent full-size `<button>`/`<a>` labelled by the header, with actions above it (z-index 2) |
| 6 | Every overlay (Dialog, Drawer, Popover, Tooltip, SnackbarHost) | "Hydration node mismatch" | A `<Teleport to="body">` cannot hydrate when `body` also holds the app | `useClientTeleport()`: while **hydrating**, the teleport renders right after mount; plain client mounts are unchanged |
| 7 | WDialog (and Select/DatePicker/TimePicker/Form, which embed it) | **`document is not defined` in real SSR** (Nuxt) | `immediate` watchers run during SSR; the "closed" branch called `document.removeEventListener` | Guard plus the watcher source `open && teleportReady` |
| 8 | WDialog, WNavigationDrawer | Hydrated, initially open → **no focus trap** | The post-flush watcher ran before the deferred panel existed | Same watcher source: the trap waits for the panel |
| 9 | WThemeEditor | Hydration attribute mismatch on headings | `Math.random()` IDs | `useId()` |
| 10 | `attachTilt` (core) | Endless rAF loop / `NaN` transforms | A zero-size box gave `NaN` spring targets, which never settle | Ignore zero-size boxes; clamp the pointer position; relax when disabled mid-hover; remove the CSS vars on detach |
| 11 | `useTilt` (Vue + React) | `tiltMax` changes were ignored | Options captured once | Reactive options; re-attach on change |
| 12 | `attachRipple` / WButton | Toggling `icon` didn't centre the ripple | `centered` captured once | `centered` accepts a getter, read on every press |
| 13 | WSwitch (Vue + React) | After a lost pointer capture, plain hover dragged the thumb | `start` never cleared without pointerup/cancel | Handle `lostpointercapture` |
| 14 | WTransition (group) | Leaving items jumped by their margin and grew by their padding | `left/top` place the margin box; `width/height` follow `box-sizing` | Pin with `margin: 0; box-sizing: border-box` |
| 15 | WList | Custom padded/min-height items stopped collapsing at their padding, then snapped | Only `block-size` was animated | Animate padding, margin and `min-block-size` too |
| 16 | `useScrollProgress` | A container ref that appeared after mount was ignored (listened to `window`) | Read once in `onMounted` | Watch and re-bind |
| 17 | WGlass (Vue + React) | Crash without `ResizeObserver`; stale multi-MB data-URL maps after `fallback`/shrinking | Unguarded; early return kept the maps | Guard; clear the maps |
| 18 | WGlassToolbar | Arrow keys inside a `<textarea>`/`<select>`/contenteditable moved focus away | Only `<input>` was exempt | Exempt every editable target |
| 19 | Styles | **No Windows High Contrast support**; reveal-on-scroll content printed invisible; app-level reduced motion didn't stop parallax | Never handled | `preferences.css` (forced colours, reduced transparency, more contrast); print and `data-wk-reduced-motion` rules in `motion.css` |

## 2b. Contract review (inputs ↔ outputs)

A second pass checked that what a parent passes and listens to is what the child really declares,
and that every v-model behaves like a model.

| Gate | File | What it proves |
|---|---|---|
| **Template contracts** | `packages/vue/test/contracts.test.ts` | Every `<W…>` in every SFC and story template (parsed with Vue's compiler) only passes declared props (or real fallthrough/native attributes), only listens to declared emits, only fills slots listed in `component-meta.json`, and uses valid literals for union props. Story `args` are checked too. Every `.wk-*` class in the shared CSS must be produced by a component (catches typos and dead CSS). Internal components (WNavItem, WClockDial, NumberFlowDigit, WSearchList) are registered by hand |
| **Model echo** | `packages/vue/test/components/model-echo.test.ts` | No component emits `update:*`/`change` when the parent changes the model programmatically (35 models) |
| **Value types** | `packages/vue/test/components/value-types.test.ts` | Numeric option values come back as numbers through real interaction |
| **Gestures** | `packages/vue/test/components/gestures.test.ts` | `pointercancel` and `lostpointercapture` snap back and never commit |
| **Vue warnings** | `packages/vue/test/setup.ts` | Any Vue warning fails the test that produced it (`allowVueWarnings()` for intentional ones) |

| # | Area | Symptom | Fix |
|---|---|---|---|
| 20 | WPopover, WFabMenu | Mounted with `open=true`: Esc and outside press did nothing | Dismiss watcher is `immediate` (`open && teleportReady`) |
| 21 | WDialog sheet, snackbars, drawers, WListItem swipe (Vue + React WDialog) | `pointercancel` committed the gesture (dismissed / fired the action); `lostpointercapture` unbound in 6 components | Cancel snaps back; lost capture = cancel |
| 22 | WSwitch (Vue + React) | Drag moved the wrong way in RTL | The inline transform multiplies by `--_dir` |
| 23 | WGlassSwitch | Cancel toggled; the click guard could swallow the next click | Cancel is a no-op; guard released with `setTimeout(…, 0)` |
| 24 | WPopover | No `closed` event (WDialog had one) | Emitted after the leave transition |
| 25 | WDatePicker, WTimePicker | `blur` carried no `FocusEvent` | Forwarded like WTextField |
| 26 | WSlider (Vue) | `change` fired with the **previous** value, and also when nothing changed | A `defineModel` ref is stale right after the write: emit the locally computed value; commit only on change (core `slider.ts`). React `onValueCommit` likewise |
| 27 | WCombobox (single) | Blur/Enter without an edit emitted `change` | Only an actual change emits |
| 28 | WChip in WCombobox chips | `tabindex`/`@keydown` passed as undeclared props (TS error, silent at runtime) | `v-bind` of an attrs object |
| 29 | WSearch (new) | Two `search` landmarks with the same name in the full-screen view (axe `landmark-unique`) | The view header is not a landmark; the modal dialog is named |

## 3. Patterns to apply to every component (Vue now, React/Angular when porting)

### 3.1 Attribute routing for wrapper-rooted controls
If the root is a `<label>`, `<span>` or `<div>` around the real control:
```vue
<script setup lang="ts">
defineOptions({ name: 'WThing', inheritAttrs: false })
</script>
<template>
  <label :class="['wk-thing', $attrs.class]" :style="($attrs.style as any)">
    <button v-bind="{ ...$attrs, class: undefined, style: undefined }" role="switch" />
  </label>
</template>
```
- `computed(() => attrs.x)` over `useAttrs()` **is** reactive in Vue 3.5. Don't "fix" it.
- If the component sets its own ARIA, put user attrs **first** and the internal ones **last** in one
  object, and *merge* `aria-describedby`.
- React mirror: `className`/`style` on the root and `{...withHandlers(rest, { onClick, … })}` on the control.

### 3.2 Clickable card with nested actions → stretched overlay
Never make a container `role=button` or `<a>` when it contains buttons. Keep the root a plain `div`,
render a transparent `<button>`/`<a>` with `position:absolute; inset:0; z-index:1`, label it with
`aria-labelledby` = header id, and lift the actions to `z-index:2`. Draw the focus ring **inside**
(`outline-offset: -width`), because the card clips overflow.

### 3.3 Overlays and SSR
- Teleported content: `const ready = useClientTeleport()` and `<Teleport v-if="ready">`.
  - Server detection uses `inject(ssrContextKey)` (DOM-shimmed servers and tests define `window`).
  - Hydration detection: Vue's `hydrateNode` sets `vnode.el` **before** `mountComponent`, so
    `getCurrentInstance().vnode.el != null` during `setup()` means "hydrating".
- Any watcher that manages focus, scroll lock or document listeners for teleported content must
  watch `open && ready`, and must early-return when `typeof document === 'undefined'`:
  **`immediate` watchers run during SSR.**
- IDs: only `useId()` (SSR-stable). Never `Math.random()`, `Date.now()` or module counters.

### 3.4 Lifecycles
- Module-level singletons with global listeners must be ref-counted and released on scope dispose.
- Options that come from props must be passed as getters (or the effect must re-attach). A value
  captured at setup silently ignores later prop changes.
- Pointer drags must reset on `pointerup`, `pointercancel` **and** `lostpointercapture`.
- Guard optional platform APIs (`ResizeObserver`, `IntersectionObserver`, `animate`).
- Physics fed by measurements must reject degenerate input (zero-size boxes give `NaN`, and a `NaN`
  spring never settles).

### 3.5 User preferences (CSS)
| Preference | Rule |
|---|---|
| `forced-colors: active` | Shadows and backgrounds vanish. Give elevated surfaces and borderless buttons a `CanvasText`/`ButtonText` border. Paint small state indicators (switch, slider, radio dot, progress, tab and nav indicators, badges) with `forced-color-adjust: none` and system colours (`Highlight`, `HighlightText`, `Canvas`, `CanvasText`, `GrayText`). Focus rings must use `outline` (kept by the browser). |
| `prefers-reduced-transparency: reduce` | Glass becomes an opaque `surface-container-high`. |
| `prefers-contrast: more` | `outline-variant` → `outline`; glass gets more opaque. |
| `prefers-reduced-motion` / `data-wk-reduced-motion` | Degrade (zeroed distances, cross-fades) rather than delete; parallax stops. |
| `print` | Reveal-on-scroll content must print visible. |

`packages/core/test/stability.test.ts` fails if `preferences.css` targets a class that no longer
exists, so a component rename cannot silently break high-contrast support.

## 4. Sweeps that came back clean (and how to rerun them)
- **Hover gating:** every `:hover` rule sits inside `@media (hover: hover)`, so there are no sticky
  hovers after a tap. Check by parsing the CSS with brace tracking (a grep cannot see nesting).
- **Mouse-only events:** there are no `mouseenter`/`mousedown`/… handlers in either adapter; pointer
  events are used everywhere.
- **RTL arrow keys:** every horizontal roving widget flips arrows in RTL (`navigationIntent(key, orientation, rtl)`).
  WGlassMagnifier's arrows are spatial (they move a lens) and are correct as they are.
- **Timers after unmount:** the remaining un-cleared timeouts only set flags, emit (a no-op once
  unmounted) or focus a null-checked ref.

## 5. Numbers
- Tests: **927 → 1459 → 1546 (contract review) → 1636** (with WRangeSlider, multi-select WCombobox and WSearch). This includes 324 story-audit tests, 163 DOM-less SSR tests and the regression suites.
- CSS: 175.06 kB → 179.13 kB → 183.73 kB (27.7 kB gzip), still byte-identical between `wavekit-vue.css` and `wavekit-react.css`.
- Typecheck and build: clean.
