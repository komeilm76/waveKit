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

## v0.2 lessons (overlays & composite widgets)
- **`offsetWidth ?? fallback` never falls back.** Layout sizes are `0`, not `null`, in jsdom and for `display: none` elements. Use `||` for size fallbacks. A swipe on the snackbar dismissed on *any* drag because `width` was 0.
- **Template refs inside `v-for` are not guaranteed to be in item order.** Use a function ref, `:ref="(el) => (items[i] = el)"`, when the index matters (keyboard navigation).
- **Live regions must exist before their content.** Render permanent `role="status"` / `role="alert"` containers and insert messages into them; a region created together with its text is often not announced.
- **Teleport breaks CSS inheritance but not provide/inject.** Put theme data (including seed colours) into the injected config and re-apply it on every teleported root (`useThemeScope`). Otherwise dialogs and menus in a dark section render light.
- **`provide` on a sibling cannot reach its neighbours.** `WSnackbarHost` is a sibling of the code calling `useSnackbar()`, so the default must be an app-level singleton queue.
- **Listeners on a component with `inheritAttrs: false` are untyped under `strictTemplates`.** `@keydown` on `<WPopover>` fails to typecheck; attach it to an element inside the slot instead.
- **Literal attribute objects widen to `string`.** `'aria-haspopup': 'listbox'` inside `computed(() => ({...}))` fails `v-bind` checks; annotate the computed as `HTMLAttributes`.
- **Global keyframe names collide across components.** Two SFCs defined `wk-spinner-rotate` differently; the last one loaded wins. Prefix keyframes with the component name.
- **A controlled `defineModel` updates only after the parent re-renders.** Two synchronous clicks in a test see the stale value. Await `nextTick()` between interactions (real users can't click twice in one tick).
- **DOM attributes update on the next tick; `.focus()` is immediate.** Assert ARIA attributes after `await nextTick()`.
- **The story smoke test catches real bugs.** `max="99"` in a story passed a *string* to a `number` prop; the story-render test failed on the Vue warning. Never name a story export `Error` (it shadows the global).
- **Teleport also drops `dir`.** A popover in `<body>` reports `direction: ltr` inside an RTL page. Copy `getDirection(anchor)` onto every teleported root.
- **`aria-activedescendant` must reference a rendered element.** In a virtual list, render the target row synchronously *before* changing the active id.
- **Nested light-dismiss layers need a stack walk.** Checking only the top layer let a press in the parent menu leave the submenu open (or close both). Walk from the top, dismissing until a layer contains the target.
- **Velocity in tests needs elapsed time.** Same-tick synthetic pointer events look like infinite-speed flicks; wait longer than the tracker window (100 ms) to simulate a slow drag.
- **`vi.useFakeTimers()` deadlocks helpers that await a real `setTimeout`.** Use `{ shouldAdvanceTime: true }`.
- **Explicit bindings beat `v-bind="$attrs"` even when `undefined`.** Merge the attribute in script (`useAttrs()`) instead.
- **A wrapper's prop spread freezes reactive props.** Use getters in test wrappers for values you change later.
- **Never nest interactive controls.** A switch inside a button-row is invalid HTML; interactive list rows and trailing controls are mutually exclusive.

## v0.3 lessons (motion engine)

- **jsdom has no WAAPI.** Stub `HTMLElement.prototype.animate` with a recorder (`keyframes`, `options`, `finish()`), assert on what was *requested*, and delete the stub in `afterEach`. Animating to the pose the element already has is a no-op, so `set()` a different pose first.
- **jsdom's `CSS.supports` returns `true` for everything.** Spy on it (`vi.spyOn(CSS, 'supports').mockReturnValue(false)`) to test fallbacks.
- **`@vue/test-utils` stubs `<transition>` and `<transition-group>`**, so leave hooks never run. Presence tests need `global.stubs: { transition: false, 'transition-group': false }`.
- **Vue lifecycle order:** a child's `beforeUnmount` runs *before* the parent transition's `leave` hook. Tear down listeners there, but keep the animation controller usable for the exit.
- **Reordered children don't re-render**, so a child's `onBeforeUpdate` can't FLIP list moves. The parent (WPresence) snapshots and FLIPs instead. With `:css="false"`, `<TransitionGroup>`'s move class is disabled.
- **Cancel a running FLIP before measuring the target box.** `getBoundingClientRect` includes transforms.
- **v-model + synthetic events in one tick:** the child prop updates on the next render; `await nextTick()` between key presses. Emit `change` from the event's own value, not from the (possibly stale) prop.
- **Generic mount helpers erase prop types** (`setProps` fails vue-tsc). Cast the helper `as typeof mount`.
- **`erasableSyntaxOnly`** forbids constructor parameter properties (`constructor(public x)`), even in tests.
- **Moving SFC `<style>` into separate files changes cascade order** inside a layer. Keep the index dependency-ordered (a component after the components it renders) and guard it with a test.
- **Expected values in geometry tests:** derive them on paper from the formula. Two of my first expectations were wrong (FLIP origin is top-left; transforms are composed translate → rotate → scale), not the code.

## v0.4 lessons (data and forms)

- **Count user-visible length in graphemes**, not `.length` (UTF-16 units) or `[...s].length` (code points). A family emoji is 8 units, 5 code points and 1 grapheme. Use `graphemes()` (`Intl.Segmenter`).
- **`structuredClone` throws `DataCloneError` on Vue reactive proxies.** Deep-`toRaw` plain objects and arrays first (`unwrap` in `useForm.ts`); Files and Dates clone fine once unwrapped.
- **A `defineModel` ref is stale right after you write it** when the parent controls the value: the local updates only when the new prop arrives on the next render. Compute the new value into a local, assign it, and use the local for any follow-up logic (announcements, emits).
- **Re-labelled buttons keep focus.** When pagination re-renders numbers in place, focus stays on the same DOM node even though its meaning changed. Move focus explicitly to the semantic target (`[aria-current="page"]`) after `nextTick`.
- **`<Transition mode="out-in">` mounts the new child later.** Focusing "the new panel" on `nextTick` focuses the old one. Mark focus as pending and complete it in the transition's `@enter` hook, with a `nextTick` attempt as fallback (test-utils stubs transitions).
- **Modifier keys aren't in `update:modelValue`.** For Shift-range selection, record `shiftKey` on the checkbox's `pointerdown`/`keydown` and read it in the update handler.
- **Generic SFCs (`<script setup generic="T">`) don't satisfy Storybook's `Meta<typeof C>`.** In the story file, cast once: `const C = Table as unknown as DefineComponent<any>` and use `satisfies Meta`.
- **`usePointerModality()` starts as `'mouse'`**, so it can't tell a phone from a desktop before any input. To detect a touch device (e.g. to offer the camera), use `matchMedia('(any-pointer: coarse)')` and also treat recent touch input as a touch device.
- **The default test viewport is "compact"** (the `matchMedia` stub returns false for all `min-width` queries). Responsive components then render their phone variant. Call `setViewport(1280)` in `beforeEach` for desktop tests.
- **Async validation in tests:** a rule that resolves after a `setTimeout(5)` is not done after one `nextTick`. Wait real time (`setTimeout(20)`) before asserting.

## Storybook 11
- `--no-open` was **removed** (opening a browser is now opt-in with `--open`).
- Builder docgen is **deprecated**; the docgen server (`features.docgenServer`) is the default when TypeScript is available. Don't configure `docgen`.
- Use `defineMain` from `@storybook/vue3-vite/node`. `Meta`, `StoryObj`, `Preview` and `composeStories` come from `@storybook/vue3-vite`.
- `vite.config.ts` in library mode leaks into Storybook. Delete `build.lib` and `rollupOptions.external` in `viteFinal`.
- `--host 0.0.0.0` makes Storybook warn that it is reachable on the network. That's fine for a dev sandbox; restrict `core.allowedHosts` in shared environments.
- **Stories double as tests:** `composeStories` plus mount renders all stories in Vitest and fails on any Vue warning.

## Build
- Externalise `@wavekit/core` (JS) in the Vue library build; it is a dependency, so bundling it would duplicate it in apps. The core CSS is still inlined into `wavekit-vue.css` for one-line setup. This cut the JS from 80 kB to 53.5 kB.
- **Static files for Storybook** (`llms.txt`, Markdown twins) go in a gitignored `.storybook/public/` folder, which is listed in `staticDirs` and regenerated by the `storybook` / `build-storybook` scripts (`npm run llms && …`).

## Typed component `v-model` (v0.5)
- `v-model` on a component whose emitted value is a wide union (`ButtonGroupValue | ButtonGroupValue[] | null`, `string | number | undefined`) into a narrow ref (`'light' | 'dark'`) **passes Vitest and fails `vue-tsc`**. Bind `:model-value` and narrow inside `@update:model-value`. Run `npm run typecheck` before every commit, not just tests.

## CLIs and Node packages (v0.5)
- **Never call `process.exit` inside library code.** `main(argv, io)` returns the exit code and only the bin exits. Tests then inject an in-memory IO object (files, stdout, stdin, fetch).
- **Handle `EPIPE`** in the bin. `cli | head -1` closes the pipe early; without a handler Node prints a stack trace.
- **Optional peer dependencies** (`peerDependenciesMeta: { nuxt: { optional: true } }`): a required peer makes npm install the whole framework for every consumer.
- **Integration modules** (Nuxt, later Vite plugins and Angular schematics) should be a pure `plan()` function plus a thin shell. The real host lifecycle needs a real host, so unit tests mock the kit, and one packed-tarball end-to-end run (`npm pack` → install → build → curl) proves the wiring.
- **`npm pack --pack-destination dir`** fails if `dir` doesn't exist; run `mkdir -p` first.
- **Killing servers:** `pkill -f pattern` from a shell whose own command line contains the pattern kills that shell too. Look up the PID with `pgrep` and `kill` it, and check afterwards that the port is free; a "killed" server was still listening on 3999 hours later.

## React adapter (v1.0)
Full write-up: [React adapter & parity](./react-adapter-and-parity.md). The short version:
- `fn?.(sideEffect())` skips `sideEffect()` when `fn` is undefined. Compute first, then call the optional callback.
- React 19 `act()` flushes only when its scope ends. Step chained transitions through several short `act` scopes (`flushTransitions`, `advanceInSteps`).
- StrictMode double-runs effects. Never detect "first run" with a ref; compare with the previous value. Don't clear one-shot animation timers in cleanups.
- Activate focus traps from the panel's callback ref (the panel mounts after `open` flips); release them in the `open` effect's cleanup.
- Port components with `...rest` on Vue's `$attrs` element: merge `class`/`style`, chain handlers.
- Mount Vue with plain `createApp` when comparing DOM: test-utils `mount` adds a wrapper and stubs transitions.
- SSR tests in `// @vitest-environment node` need the jsdom setup to be skipped (`if (typeof window !== 'undefined') await import(…)`).
- vue-tsc narrows template `v-if` only on the literal expression: moving `selectedItem && …` into a computed `hasPanel` loses the narrowing inside the block. Keep `selectedItem && hasPanel`.

## Stability audit (v1.0)
Full write-up: [Stability audit](./stability-audit.md). The short version:
- **`immediate` watchers run during SSR.** Anything in them that touches `document`/`window` crashes real Node SSR, and jsdom-based SSR tests **cannot** see it. Keep a `// @vitest-environment node` render test for every story.
- **`<Teleport to="body">` can't hydrate.** Render teleported content after mount while hydrating (`useClientTeleport`). Watchers that manage focus for that content must watch `open && ready`, or the focus trap runs before the panel exists.
- Detect hydration in `setup()` with `getCurrentInstance().vnode.el != null` (`hydrateNode` assigns `el` before `mountComponent`). Detect the server with `inject(ssrContextKey)`, not `typeof window`.
- `Math.random()` IDs cause hydration attribute mismatches. Use `useId()`.
- Wrapper-rooted controls (`<label>`/`<span>` around a button or input) need `inheritAttrs: false`, or `aria-label` lands on the wrapper (axe `aria-prohibited-attr`). React mirror: `withHandlers(rest, own)`.
- A clickable container with nested buttons must not be `role=button` or `<a>`; use a stretched overlay action.
- Values captured from props at setup (`useTilt(el, on, { max: props.tiltMax })`, `centered: props.icon`) silently ignore later prop changes. Pass getters.
- Pointer drags must also end on `lostpointercapture`.
- A `NaN` spring target never settles, so an endless rAF loop follows. Reject zero-size measurements.
- Leak tracking in Vitest + jsdom: `window.addEventListener`, `requestAnimationFrame` and `setInterval` are own bound properties of `window`. jsdom's own rAF runs on an internal `setInterval`, so filter it by stack. Test the tracker itself.
- `@vue/test-utils` stubs `<Transition>` **and** `<TransitionGroup>` by default. Pass `global.stubs: { transition: false, 'transition-group': false }` to test enter/leave hooks or the real root element.
- Windows High Contrast drops backgrounds and shadows: see `core/src/styles/preferences.css`.

## Contract review and new components (v1.0)
- **A `defineModel` ref is stale right after you write it** when the parent owns the value: the
  parent re-renders later. `model.value = next; emit('change', model.value)` emits the *old* value,
  and so does any computed derived from it. Compute the next value locally and emit that.
- **Typed child components reject undeclared attributes in templates** (`tabindex`, `@keydown` on
  WChip → TS2353), although they work at runtime as fallthrough. Pass them through
  `v-bind="attrsObject"` from a helper returning `Record<string, unknown>`.
- **Generic SFCs (`<script setup generic="M">`) in tests:** `h(Comp, props)` fails to typecheck
  (TS2769). Use `const hh = h as unknown as (c: unknown, props?: Record<string, unknown>) => VNode`.
  Registering one as `Component` needs `as unknown as Component`.
- **Window-size-dependent markup must wait for mount.** On the server `matchMedia` is unknown (false),
  so a component that renders different elements per size class mismatches on hydration. WSearch
  resolves `view="auto"` after `onMounted` and renders the docked bar first (it looks identical).
- **Never nest a `<form>` in a component** that apps will put inside their own form: the HTML parser
  drops the inner form, breaking hydration. Handle Enter in `keydown` instead. Inputs teleported out
  of the app's form (full-screen views) need a hidden input in place to keep `name` submitting.
- **One search landmark per search.** A modal search view whose header repeats `role="search"` with
  the same name fails axe `landmark-unique`; the dialog's own name is enough.
- **Copy SVG paths from `stories/icons.ts` programmatically; never retype them.**

## Interaction states and positioning (v1.0)
- **Check states in a real browser, with real input.** jsdom has no layout or pseudo-classes.
  Headless Chrome reports `(hover: none)` unless launched with
  `--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4`,
  and `CSS.forcePseudoState(:active)` cannot trigger components that press via `[data-pressed]`:
  use `mouse.down()`. Thresholds of ±1 px missed a real 1 px offset; use ±0.6 px for icons.
- **Never style app icons with `> svg`.** Apps wrap icons (`<span v-html>`, icon components); the SVG
  then falls back to its `width="1em"` attribute and the text baseline. Target any descendant SVG,
  inside `:where()` so component and app rules still win (layered rules also beat SVG presentation
  attributes), and only set `fill` on SVGs without one (stroke icon sets ship `fill="none"`).
- **Don't rely on an app-level reset for box sizing.** Components rendered outside `.wk-app` were
  content-box; `:where([class^='wk-'], [class*=' wk-'])` costs nothing and makes them self-contained.
- **`overflow: hidden` with `line-height: 1` clips descenders.** For single-line ellipsis use
  `overflow: clip visible`.
- **Mixing a 9999 px radius with small corners squares them off:** when adjacent radii exceed the
  box, CSS scales *all* radii of that box by the same factor. Use `calc(var(--_h) / 2)` for pills.
- **`$slots.default` is truthy for a slot that renders only a `v-if` comment.** Pass the slot
  conditionally (`<template v-if="…" #default>`) and hide `:empty` wrappers in CSS.
- **Void elements cannot hold a `v-if` comment.** `<hr><!--v-if--></hr>` is reparsed as siblings and
  breaks hydration; branch the whole element instead. And an HTML comment at the top of a template
  turns the component into a fragment (attrs stop falling through): put notes in the script.
- **Absolutely positioned labels add no intrinsic width.** A field whose only in-flow content is
  its value shrinks to that value in shrink-to-fit layouts; a zero-height, `aria-hidden` copy of
  the label restores the natural width.
- **Scroll regions need `min-inline-size: 0`** as flex/grid items, or they widen the page.
- **Every pressed rule must exclude disabled** (or live under a root with `pointer-events: none`),
  and a focused error field must still look different from an unfocused one.

## Open-items follow-up (v1.0)
- **State layers as currentColor gradients work on any fill.** A `background-color` hover override
  loses to more specific selected/today rules; `background-image: linear-gradient(color-mix(in
  oklch, currentColor X%, transparent) ×2)` stacks on top of whatever fill the element already has.
- **Parse selectors with `:is()` in mind.** A naive `split(',')` cuts `:is(a, b):hover` apart; split
  only at top-level commas and expand `:is()` lists before checking which classes have which states.
- **In current M3, pressed equals focus (0.10).** 0.12 was M2. Press motion (the shape squish) keeps
  pressed distinguishable.
- **Decide browser-only things after mount.** Template refs are null in setup, and `CSS.supports`
  and `matchMedia` do not exist on the server. Anything that changes markup must render the server
  answer first, then switch.
- **Media queries during hydration:** a component hydrating server HTML must render with the
  server's answer (no window, so `compact`) and switch after mount; a plain client mount can use the
  real value on the first render. Detect hydration via `instance.vnode.el` being set during setup
  (`useClientSettled`). React's `useSyncExternalStore` does this through `getServerSnapshot`.
- **`:last-child` breaks when decoration comes last.** The outlined field's `<fieldset>` outline is
  the last child, so `.action:last-child` never matched. Don't key layout on child order when the
  component injects decorative children.
- **`vue-component-meta` drops exposed names that are also props** (`open`, `anchor`). It cannot be
  recovered from its output, so merge the SFC's `defineExpose` keys yourself.
- **Mouse-only conveniences need an accessible twin.** `row-click` on non-focusable rows is fine
  only if each row also has a real link or button — or the table is a keyboard grid (`grid`,
  where Enter on a cell fires `row-activate`).

## Button shape, expansion panels and gesture precision (v1.0)
- **Never animate a radius from 9999 px.** Springs with overshoot push the value past the
  target, and CSS clamps a too-large radius by scaling every corner of the box, so the corners
  jump between shapes. Use the finite pill radius `calc(height / 2)`.
- **`background-image` does not transition.** State layers built from gradients appear at once;
  animate opacity on a pseudo-element if a fade is needed.
- **Test touch gestures with real touch input, not only jsdom.** On touch the browser captures the
  pointer implicitly to the element under the finger. Capturing on the surface then fires a
  *bubbling* `lostpointercapture` from that child, which a handler on the surface sees as its own
  capture loss. Listen with `.self` (or check `target === currentTarget`). jsdom has no implicit
  capture, so only a browser run found this.
- **Don't capture on pointerdown in a container that holds buttons.** Capture retargets the
  following click to the container, so mouse clicks on the button are lost. Skip interactive
  targets and capture once the movement passes the slop.
- **Slop depends on the pointer:** about 4 px for a mouse, 8 px for a finger. Measure the drag from
  where the slop ended, or the surface jumps. Exception: a control whose handle sits under the
  finger (a switch thumb) should track the finger's absolute position.
- **Measure velocity at release time,** over the last ~100 ms only. Otherwise a flick, a pause and
  a lift still reads as a flick, and a slight settle-back as the finger lifts cancels an armed
  swipe.
- **Scope click suppression to the surface and release it on the next pointerdown.** A global
  capture-phase blocker swallowed an unrelated later click.
- **One pointer owns a gesture.** Check `pointerId` on move, up and cancel, or a second finger
  steers or ends it.
- **Sliders on touch must leave vertical scrolling to the page:** wait for the slop, drag only on
  horizontal motion, and jump on a tap at release. `pointercancel` must revert.
- **Keep pinch-zoom:** `touch-action: pan-y pinch-zoom`, never plain `pan-y` or `none`.

## Vue component gap review (December 2026)
- **A Vue-only variant must not change the default DOM.** The parity suite compares default Vue and
  React renders. Emit variant classes and wrappers only when the variant is active (`size !== 'xs'`,
  wrap the tab label only when `item.icon` is set).
- **`defineModel<number>({ default: undefined })` fails to typecheck** (no overload). `defineModel<number>()`
  works but types `update:modelValue` as `number | undefined`. When the component never emits
  `undefined`, use `defineModel<number>({ default: undefined as unknown as number })`: unbound at runtime,
  `number` in the emitted type (WButton `selected`, WTabs, WScrollField).
- **Expose a component length as a token defined in `base.css :root`** (`--wk-slider-length`), not as a
  `var(--x, fallback)`: the `tokens-usage` gate requires every referenced `--wk-*` property to be defined.
- **Composite widgets with an inner tab sequence** (a rich tooltip with actions): handle Tab from the
  trigger into the first action, Shift+Tab back to the trigger, and Tab past the last action out of the
  widget. Keep the tooltip open while focus is inside it, and close it on a pointerdown elsewhere for touch.
- **Index tuples with a literal type** (`(1 - i) as 0 | 1`). Arithmetic widens to `number`, and indexing
  a tuple with `number` adds `undefined`.

## Vue API review (December 2026)
- **Merge ID references, never replace them.** `:aria-describedby="joinIds($attrs['aria-describedby'], ownId)"`.
  With `inheritAttrs: false` and `v-bind="$attrs"`, an explicit binding placed after the spread wins.
  So a component's own describedby silently drops the user's unless they are joined.
- **A composite emits one `blur`.** Listen to `focusout` on the root and emit only when
  `relatedTarget` is outside it (`focusLeaves`). A teleported popup is outside the root, so emit `blur` on
  dismissal too, when focus did not come back.
- **An unknown prop is an attribute.** A field without an `error` prop renders `error="Required"` into
  the DOM when bound with `useForm`. Every field must declare the props that `FieldBinding` passes
  (`name`, `modelValue`, `onBlur`, `error`).
- **`[aria-invalid]` is not always focusable.** On a group it sits on the root; resolve to the checked or
  roving item before calling `focus()`.
- **`fromISOTime` is strict.** Normalise user-facing bounds with `fromISOTime(v) ?? parseTime(v)` before
  comparing `HH:mm` strings.
- **A controlled `open` can start `true`.** Watch `open && teleportReady` with `immediate` and
  `flush: 'post'`; a plain `watch(open)` never runs for the initial value.
- **The parity suite keeps Vue-only API additions honest.** Error states, `readonly` and `size` add
  attributes only when used, so the default Vue DOM still matches React.

## Directives and gap components (December 2026)
- **`binding.instance` is the template owner, not the nearest provider.** A directive inside a
  WThemeProvider's slot gets the *parent* component's instance, so `inject` through it misses the
  provider. Providers register their root element; `configFor(el)` walks up the DOM.
- **Directive state belongs to the element.** Keep it in a per-element symbol map and swap the
  handler in `updated`; re-binding listeners in `updated` cancels gestures in progress. Modifiers are
  compile-time literals, so only the value can change.
- **A directive that adds `aria-describedby` must re-add it in `updated`.** Vue's patch overwrites the
  attribute with the template's value.
- **IntersectionObserver fakes need ratio, `intersectionRect` and `rootBounds`.** A fake with only
  `isIntersecting` hides the "taller than the viewport" and "first callback" bugs.
- **Clicking a checked radio fires no `change`.** "Tap the current star to clear" needs a click handler.
- **One input beats N inputs for one-time codes.** Per-box inputs break SMS autofill, paste, undo and
  screen readers.
- **`type="number"` is the wrong base for a number field.** Use `type="text"` + `role="spinbutton"` +
  `inputmode`, and parse a decimal comma yourself.
- **Platform-dependent text must be resolved after mount** (WKbd's ⌘/Ctrl), or the server HTML
  hydrates with a mismatch on Apple devices.
- **Generic SFCs in Storybook meta:** use `as unknown as DefineComponent<any>`, as in the WDataTable
  stories; `as unknown as Component` is rejected by `Meta['component']`.
- **The token guard counts a quoted `'--wk-x'` as defined.** A public CSS hook such as
  `--wk-rating-color` needs code that sets it (here the `color` prop), not just a `var()` fallback.
- **Measure a full-width option against a parent with its own width.** Storybook's centred canvas
  shrink-wraps its story, so `inline-size: 100%` resolves to the element's own width and looks like a
  bug ("`block` does nothing"). Wrap such stories in a sized frame.
- **Size scales belong in variables, not modifier rules.** WTextField's five sizes change seven
  custom properties (`--_h`, `--_px`, `--_px-icon`, `--_icon`, `--_action`, `--_row-pt`, `--_float-y`),
  and every dependent rule reads them. Derived offsets written for one size (the outlined
  `--_label-x`, a 40 px toggle with `margin: -8px`) are the bugs to look for, and only geometry
  measured at each size finds them.
- **Guards that pin literals need updating with the change, but keep the intent.** When a value
  moved into a variable, the assertion now checks both the `var()` and the variable's default value.
- **A focus trap must know about teleported layers.** "Inside" in the DOM is not "inside" for the
  user: a menu opened from a dialog lives under `<body>`. Ask the dismiss-layer stack whether the
  target sits in a layer anchored inside the trap. Test focus *after* opening something inside a modal.
- **Measure layout size, not the bounding box, for anything that may mount mid-transform.**
  `getBoundingClientRect()` includes transforms. A `ResizeObserver` never corrects a map built from
  it, because the layout size never changed.
- **Never trust the rAF timestamp against `performance.now()`.** The timestamp is the frame start
  and can be earlier than the time the loop was kicked. Clamp `dt` at 0, or read `performance.now()`
  in the frame.
- **Decide a gesture from the pointer, not from the animation.** A flick can end before the next
  frame moves the spring, so release logic reads the drag target.
- **Test the click that follows a gesture.** Browsers send a `click` after a drag (to the pressed
  element, or always to the capturing element for touch). Every drag or press-to-open needs a
  suppression path, and a test that fires that click.
- **Vue Test Utils stubs `<Transition>` by default.** Script-driven enter/leave hooks never run in a
  test until the mount passes `global: { stubs: { transition: false } }`.
- **A Transition `enter` hook runs before the re-render of state it changed.** WPopover positions
  the surface inside the hook, so it writes the new `left`/`top` straight onto the element before the
  motion measures it. Otherwise the first frame is computed against the old position.
- **Don't use 0 as "never" for a time stamp.** Fake timers start `performance.now()` at 0, so
  `now <= swallowUntil` with `swallowUntil = 0` swallowed a real click. Use `-Infinity`.
- **A morph that clips must draw its shadow separately.** `clip-path` cuts off `box-shadow`, and a
  `filter: drop-shadow()` on an ancestor would make it a backdrop root and break the glass. Give a
  sibling layer the clip's geometry and let it draw the rim and the shadow.
- **A hard `min-width` on equal tabs is an overflow bug waiting for a narrow phone.** Express the
  design width as a preference (a strut with `max-inline-size: 100%` inside `minmax(0, 1fr)`
  columns) and check the bar at 300 px.
- **Ray-traced refraction can fold the image over.** Steep bezels make `1 + d′(s)` negative near the
  rim, so the backdrop mirrors there and knots in the corners. A grid backdrop hides it on straight
  edges; text shows it at once (upside-down letters in the rim). Check the local scale, not only the
  displacement, and clamp it (`minScale`).
- **Do not scale a backdrop-filtered element up.** Its filter map is built for its layout size. Lay it
  out at its largest size and scale down from there.
- **Glass inside glass sees only its parent.** `backdrop-filter` (like filter, opacity < 1, mask and
  clip-path) makes an element a backdrop root. A nested lens that extends past its parent shows a
  torn edge there. Make overlapping glass a sibling, not a child.
- **A mask clips everything its element paints, shadows included.** Give feathered glass its shadow
  from a sibling drawn at the same place. And check every pressed or lifted glass for a scale above
  1: the switch and slider thumbs had the same upscaling flaw as the tab lens.
- **Calibrate glass by eye, side by side.** Swapping the maps of the live element for candidate
  profiles in the page and screenshotting them at 3× (dark, light, RTL, at rest and between tabs)
  settled in minutes what reasoning about curves had not.
- **`aria-label` replaces the content, it does not add to it.** A nav item with a hidden label and a
  badge lost "3 unread messages" from its name. Keep a hidden label as visually hidden text instead.
- **A scroller with nothing focusable inside needs `tabindex="0"`**, but only while it overflows;
  otherwise keyboard users cannot scroll it.
- **Script focus after a touch gesture draws the keyboard ring.** Only move focus if it was already
  inside the widget; otherwise update the roving tab stop and leave focus alone.
- **Guard what is rendered, not what is written.** The pill-radius guard checked rules whose
  subject is an animated shape (`.wk-button`, `.wk-fab`), so `.wk-fab-menu--open .wk-fab-menu__fab`,
  a `.wk-fab` by another name, slipped through with 9999 px. A state rule must never set a radius to
  `--wk-radius-full` whatever its subject; the guard now says so. Trace radii per frame in Chrome:
  the bug was obvious in a 20-sample trace and invisible in a still.
- **A backdrop filter is rounded by its own element only.** An ancestor's rounded `overflow: hidden`
  clips it to the ancestor's box, square corners included. Any glass whose visible shape is cut out
  by a lens must either keep the cut equal to its own shape, or show a separately shaped layer while
  it is cut (WFabMenu's frosted drop), and refract only once the cut is the whole shape.
