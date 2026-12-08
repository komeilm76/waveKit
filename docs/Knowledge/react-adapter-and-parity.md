# React adapter and cross-framework parity

> What we learned building `@wavekit/react` (v1.0, phase 1): how Vue idioms map to React 19, how to
> reimplement Vue's `<Transition>` contract, and how a parity suite proves that two adapters render
> the **same DOM**. It also covers the React 19 testing traps we hit.

_Last updated: 2026-12-06_

## 1. Goal and the result

WaveKit's promise is "one design system, many frameworks". For that to hold, an adapter must not be
a look-alike rewrite. It must produce **the same DOM** (classes, ARIA, ids, structure) as the
reference adapter (Vue), so that:

- one stylesheet serves every framework (no per-framework CSS drift),
- the a11y contract (roles, states, relationships, keyboard maps) is identical,
- docs, `llms.txt`, MCP answers and design tokens stay framework-neutral.

**Status (phase 1):**

| Area | Result |
|---|---|
| Components ported | **21**: WThemeProvider, WButton, WSpinner, WAspectRatio, WSwitch, WCheckbox, WRadio, WRadioGroup, WTextField, WSlider, WTabs, WTooltip, WDialog, WCard, WGlass, WTransition, WDivider, WBadge, WAvatar, WProgress, WChip |
| Hooks | 8: `useMediaQuery`, `useReducedMotion`, `useColorMode`, `useWindowSizeClass`, `usePointerModality`, `useRipple`, `useTilt`, `useThemeScope` (+ `useWaveKit`) |
| Parity cases (Vue DOM ≡ React DOM) | **106 / 106** across all 21 components (static states, interactions, portalled surfaces, fallthrough attributes) |
| React behaviour tests | **84** (interaction, controlled/uncontrolled, focus management, StrictMode, SSR in a node environment) |
| CSS | `wavekit-react.css` is **byte-identical** to `wavekit-vue.css` (`cmp` passes; 175.06 kB, 26.25 kB gzip) |
| JS | `wavekit-react.js` is 59.45 kB (18.17 kB gzip) for 21 components |
| Not yet ported | 38 components: navigation (AppBar, NavigationBar/Rail/Drawer/Scaffold, NavItem), lists and menus (List, ListItem, Menu, Popover, Select, Combobox), actions (Fab, FabMenu, ButtonGroup, SplitButton, ChipGroup, Snackbar), data and forms (Calendar, DatePicker, TimePicker, DataTable, Pagination, Stepper, Form, FileUpload, Skeleton), motion (Motion, Presence, NumberFlow, TextReveal, StackCards, ScrollProgress), glass controls (GlassToolbar, GlassSwitch, GlassSlider, GlassMagnifier) and WThemeEditor |

## 2. What is shared and what is per-adapter

| Layer | Where it lives | Notes |
|---|---|---|
| Component CSS, tokens, motion utilities | `@wavekit/core/styles` | Both adapters import the same `index.css`. In v1.0 the shared field chrome (`field.css`, `listbox.css`) also moved out of the Vue package into core. |
| Config resolution (`theme`, `motion`, `reducedMotion`, `ripple`, presets, seeds, roundness, fonts; precedence **props > preset > parent**) | `core/src/config` | It was previously in Vue's `context.ts`. Both providers now call the same function, so nested providers behave identically. |
| Pure behaviour (springs, focus trap, scroll lock, velocity tracker, rubber band, dismiss rules, tilt, ripple, glass maps, initials, hashing, wavy paths) | `@wavekit/core` | Adapters attach and detach. They never re-derive maths. |
| State, events, ARIA wiring, lifecycles | adapter | Idiomatic per framework: Vue `defineModel`, React hooks, Angular signals. |

**Rule:** if two adapters would contain the same non-trivial expression, it belongs in core.

## 3. Vue → React translation table

| Vue | React (`@wavekit/react`) | Why |
|---|---|---|
| `defineModel('modelValue')` | `value` + `onValueChange` + `defaultValue` (`useControllable`) | The standard controlled/uncontrolled pair. Names follow the semantic: `checked`/`onCheckedChange` (WSwitch, WCheckbox, WRadio), `selected` (WChip), `open`/`onOpenChange` (WDialog), `value` (WRadioGroup, WTabs, WTextField, WSlider). |
| Second model / commit event (`@change` after drag) | `onValueCommit` (WSlider) | Live vs committed values are different events. |
| Default slot | `children` | |
| Named slot (`#leading`, `#actions`, `#media`) | Prop of the same name (`leading`, `actions`, `media`) | |
| Scoped slot (`#default="{ close }"`) | Function child or prop: `children={(close) => …}`, `actions={(close) => …}` | |
| Dynamic slots (`#panel-<value>`) | `panels={{ value: node }}` or `children(item)` | React has no dynamic slot names. |
| Activator slot (`#activator="{ props }"`) | `activator={(props, open) => <WButton {...props} />}` | The render prop passes `aria-haspopup`, `aria-expanded` and `onClick`. |
| `emit('close', reason)` / `@opened` | `onClose(reason)`, `onOpened`, `onClosed` | |
| `defineExpose({ focus, select })` | `ref` → `WTextFieldHandle` via `useImperativeHandle` | React 19 passes `ref` as a normal prop (no `forwardRef`). |
| Attribute fallthrough (`$attrs` on root) | `...rest` spread on the same element | Section 4 covers precedence and handler chaining. |
| `provide`/`inject` | `createContext` (`WaveKitContext`, `RadioGroupContext`) | |
| `<Teleport to="body">` | `<Portal to>` (renders nothing until mounted) | Prevents an SSR hydration mismatch. |
| `<Transition name>` / `v-show` | `<CssTransition name show keepMounted>` | Section 5. |
| `<Transition mode="out-in">` + `:key` | `<SwitchTransition name>` with a keyed child | |
| Composable returning a template ref | Hook returning a **callback ref** (`useRipple`, `useTilt`) | It attaches and detaches exactly when the element mounts or unmounts, even if it is conditional. |
| `useMediaQuery` (`ref` + listener) | `useSyncExternalStore` | Tear-free under concurrent rendering, with an SSR snapshot. |
| `useId()` (`v-0`) | `useId()` (`_r_f_`) | The formats differ. The parity normaliser canonicalises both. |

## 4. Attribute fallthrough: precedence and event handlers

Vue merges fallthrough attributes onto the root element with these rules: `class` and `style` are
**merged**, listeners are **chained**, and any other attribute **overrides** the component's own
binding (even an `undefined` one).

The first React port of 11 components accepted only `className`, so `style`, `id`, `data-*`,
`aria-*` and event props were silently dropped. That is a real API gap, and the parity suite only
caught it once fallthrough cases were added. The fix, applied consistently:

```tsx
export interface WCardProps extends Omit<HTMLAttributes<HTMLElement>, 'onClick' | 'children' | /* own props */> { … }

<Tag
  {...rest}                                           // user attributes first
  className={cx('wk-card', …, className)}             // merged
  style={{ ...computedVars, ...rest.style }}          // merged
  onKeyDown={chain(onKeyDown, rest.onKeyDown)}        // chained, never replaced
/>
```

- `Omit<HTMLAttributes, keyof OwnProps>` avoids clashes such as `content`, `color` and `defaultValue`, which already exist on `HTMLAttributes`.
- `chain(...handlers)` (`internal/events.ts`) runs the component's handler, then the user's.
- When the component computes an a11y attribute that a user may legitimately override (WRadioGroup's `aria-describedby`), use `rest['aria-describedby'] ?? computed` to match Vue's "user wins".

## 5. Re-implementing Vue's `<Transition>` in React

Every WaveKit animation is CSS (springs compiled to `linear()`), driven by the six Vue transition
classes. React has no built-in equivalent, so `CssTransition` reproduces the **exact class protocol**.
That way the same CSS works unmodified:

| Phase | Classes on the element | Advances when |
|---|---|---|
| `enter-from` | `X-enter-from X-enter-active` | **two** animation frames later (the "from" state must be painted first) |
| `enter-to` | `X-enter-active X-enter-to` | `transitionend`/`animationend` whose `elapsedTime` ≥ the longest duration, or a timeout of (longest delay + duration + 1 ms) |
| `entered` | none | |
| `leave-from` → `leave-to` | as above, `leave` | the same; then `exited` → unmount (or `display: none` with `keepMounted`, the `v-show` case) |

The lessons:

- **Read durations from computed style** (`transition-duration` and `animation-duration` plus delays, comma lists) just like Vue does. Then a component never hard-codes a time that the CSS might change. An explicit `duration` prop exists for JS-measured cases.
- **Filter end events by target and elapsed time.** A child's `transitionend` bubbles up, and with several properties the shortest one fires first.
- **Lifecycle hooks** (`onBeforeEnter`, `onEnter`, `onAfterEnter`, `onBeforeLeave`, `onAfterLeave`) receive the element. WTransition sets its `--wk-t-enter-*` variables in `onBeforeEnter`, and WDialog uses `onAfterEnter`/`onAfterLeave` for `onOpened`/`onClosed`.
- **`SwitchTransition` (out-in):** keep rendering the old keyed child, set `show=false`, and on `onAfterLeave` swap in the pending child and enter it. A child with the same key and new props updates in place.

## 6. React 19 specifics that shaped the code

| Topic | Lesson |
|---|---|
| **StrictMode double effects** | A "first run" ref inside an effect replays enter animations, because the effect runs twice. Compare against the previous value (`prevShow.current !== show`) instead. A test asserts that `onBeforeEnter` does not fire on mount under StrictMode. |
| **Effect cleanups vs one-shot timers** | Clearing a "restart the shake animation" timeout in the cleanup cancels it under StrictMode's re-run. `setState` after unmount is a no-op in React 18+, so fire-and-forget is correct there. |
| **Layout effects and SSR** | `useIsoLayoutEffect` = `useLayoutEffect` in the browser and `useEffect` on the server (no warning). Use it for anything that must run before paint (indeterminate state, indicator measurement, focus trap). |
| **Focus trap timing** | The dialog panel mounts one render *after* `open` flips (the transition mounts it), so an effect keyed on `open` sees no panel. Activate the trap from the panel's **callback ref**. Deactivate it in the `open` effect's cleanup so focus returns to the activator as soon as the dialog closes, not after the leave animation. |
| **Portals and hydration** | A portal rendered on the server cannot hydrate (there is no `document.body` in SSR output). `Portal` returns `null` until `useMounted()` is true. A test renders every component with `react-dom/server` in a **node** environment. |
| **Optional call short-circuit** | `onValueCommit?.(set(next))` **never evaluates `set(next)`** when `onValueCommit` is undefined: optional calls skip their arguments. The keyboard did nothing in an uncontrolled slider without callbacks. Compute first, then call: `const v = set(next); onValueCommit?.(v)`. The parity suite caught it, because Vue moved to 100 and React stayed at 0. |
| **`verbatimModuleSyntax`** | Import event types (`type PointerEvent`, `type KeyboardEvent`) from `react`. There is no `React.` namespace without a default import. |

## 7. The parity suite

`test/parity/` is its own Vitest project (`npx vitest run --project parity`). It renders each
**contract case** with both adapters and requires the normalised DOM strings to be equal.

```ts
{
  name: 'WSlider',
  vue: V.WSlider, react: R.WSlider,
  model: { vue: 'modelValue', react: 'value' },       // the same model value goes to each adapter's prop
  cases: [
    { name: 'labelled', model: 30, props: { label: 'Volume' } },
    { name: 'keyboard End', props: { label: 'Volume' }, act: key('[role="slider"]', 'End') },
  ],
}
```

### Harness design

- **Vue is mounted with plain `createApp`, not `@vue/test-utils` `mount`.** `mount` adds a wrapper `<div>` and auto-stubs `<transition>` as `<transition-stub>`, which makes every DOM differ.
- **React** renders through Testing Library inside `act`. Both sides then wait for a 40 ms settle, so transitions and `requestAnimationFrame` steps finish.
- **Slots ↔ props:** a case's `slots` become Vue slots and React props (`default` → `children`). Slot content is a tiny element-tuple DSL (`['svg', {viewBox}, [['path', {d}]]]`). It is converted to `h()` or `createElement()`, attribute names are translated for React DOM tags (`class` → `className`, `stroke-width` → `strokeWidth`), and `Pair` tuples nest real components (radios inside a group).
- **Escape hatches:** `vue`/`react` props for genuinely different names (`maxlength` vs `maxLength`, `readonly` vs `readOnly`), and `vueSlots` for slots whose React form is a prop (`panel-b` ↔ `panels`).
- **Interactions:** `act(root)` dispatches native events (click, keydown), so both frameworks' delegation paths are exercised.
- **Portals:** `root: '.wk-dialog'` snapshots a portalled surface from `document.body`. The test fails if the snapshot is `<null>`, so a wrong selector cannot pass vacuously.

### The normaliser (`normalize.ts`) removes only legitimate differences

1. Comments (Vue's `<!--v-if-->` and Teleport anchors) and whitespace-only text.
2. Generated ids → `ID0`, `ID1`… in order of appearance, rewritten in every referencing attribute (`for`, `aria-*`, `href="#…"`, and ids inside `url(#…)` styles). Ids that are **referenced but defined outside** the snapshot (a portalled tooltip) are mapped too.
3. `useId` tokens inside auto-generated form `name`s (`wk-radio-v-0` ↔ `wk-radio-_r_f_`).
4. Attribute order, class order, inline-style declaration order.
5. Live form state is compared as **properties** (`.value`, `.checked`, `.indeterminate`). React mirrors some of these as attributes and writes a textarea's initial value as its text content; Vue sets properties.
6. `data-v-*` scope attributes.

Anything else that differs is a real difference.

### What it caught (all fixed)

| Finding | Kind |
|---|---|
| React WSlider ignored the keyboard when uncontrolled without callbacks (optional-call short-circuit) | React bug |
| WTabs (Vue **and** React) set `aria-controls` to a panel id that was not rendered when there was no panel content, a dangling reference | Shared a11y bug, now fixed in the reference too |
| 11 React components dropped `style`/`id`/`data-*`/`aria-*`/events | React API gap |
| A user's `aria-describedby` on WRadioGroup was overridden by the component's `undefined` | Precedence mismatch |
| The `class` prop was not mapped to `className`; textarea text content; external id references; generated names | Harness/normaliser gaps |

### What parity cannot catch

It compares DOM after settling, not **motion over time**, **computed layout** (jsdom has none) or
**pixels**. Those need the planned Playwright visual-regression suite against both Storybooks. It
also does not prove behaviour that leaves no DOM trace (callbacks, focus), so each adapter keeps its
own behaviour tests.

## 8. Testing React 19 components (Vitest 5 + jsdom)

- **`act()` flushes queued updates only when the scope ends.** One long `await act(() => sleep(100))` never progresses a chained transition (rAF → state → layout effect → timer → state). Use several short scopes: `flushTransitions()` in `test/helpers.ts`. With fake timers, use `advanceInSteps(ms)`: advance in 20 ms slices, each inside its own `act`.
- `IS_REACT_ACT_ENVIRONMENT = true` must be set in setup for a non-Jest runner.
- **SSR tests** use `// @vitest-environment node`. Shared jsdom polyfills must then be skipped, so the setup file does `if (typeof window !== 'undefined') await import('…/jsdom.ts')`. Otherwise the setup itself throws `window is not defined`.
- A native indeterminate checkbox is exposed as "mixed" by the browser. Assert the `indeterminate` **property**, not an `aria-checked` attribute that neither adapter sets.

## 9. Checklist: porting a component to another framework

1. Re-read the reference SFC: template structure, conditional elements, ARIA, attrs target, emitted events.
2. Copy long literals (SVG path data, icon paths) **programmatically** from the reference. Hand-retyping produced corrupted paths.
3. Map the model (section 3), slots → props or children, events → `on*` callbacks, and expose → imperative handle.
4. Spread `...rest` onto the element that receives Vue's `$attrs`; merge `class`/`style`; chain handlers.
5. Use core for every non-trivial computation. If it is missing, move it from the Vue adapter into core first.
6. Add a parity contract: static states, every variant, one fallthrough case, and the key interactions.
7. Add behaviour tests (controlled and uncontrolled, keyboard, pointer, focus) and include the component in the SSR test.
8. Add stories to the adapter's Storybook (same toolbar globals and viewports as Vue).
9. Run the typecheck, full suite and build. Confirm the adapter CSS is still byte-identical (`cmp`).
