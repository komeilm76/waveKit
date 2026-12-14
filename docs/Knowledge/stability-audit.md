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

## 2c. Interaction states and positioning (headless Chrome)

jsdom has no layout and no pseudo-classes, so this pass drove every story in a real headless
Chromium against the running Storybook:

- **States:** real mouse hover (Chrome must be launched with `--blink-settings=primaryHoverType=2,…`;
  by default it reports `(hover: none)`), keyboard focus, a real `mouse.down` for pressed (CDP
  `forcePseudoState(:active)` cannot trigger `[data-pressed]`), and release. Each control is checked
  for a visible change in every state, no reaction while disabled, and no state stuck after release.
- **Geometry:** icons centred in their box (±0.6 px) and filling their slot, text centred (±1 px),
  icon/text alignment, clipped text, overlapping text, horizontal page overflow. Run in LTR, RTL
  and at 390 px wide.
- Every finding was confirmed with a screenshot before it was fixed (several were measurement
  artefacts: a badge wrapper, the switch icon riding on its thumb, a deliberately smaller glyph).

| Gate | File | What it proves |
|---|---|---|
| **State styles** | `test/state-styles.test.ts` | Every `:hover` rule sits inside `@media (hover: hover)`; no `:active` rule applies to a disabled control (exemptions must be roots with `pointer-events: none`, and that is asserted too); icon slots size wrapped SVGs at zero specificity and keep explicit `fill`; border-box for every `wk-*` element; field label/indicator/padding rules; finite pill radii in mixed-corner groups; scroll regions shrink as flex items |
| **Markup** | `WSelect`, `WButton`, `WActions`, `WList` tests | Select label sizer; no empty button labels; WDivider renders a childless `<hr>` on the server |
| **Story audit** | `test/audit/stories.audit.test.ts` | 8 new variant stories (divider insets/vertical/labelled, button group and split button colours, chip scroll row, vertical glass toolbar) go through axe, SSR and hydration. It caught bug #45 at once |

| # | Area | Symptom | Fix |
|---|---|---|---|
| 30 | Every icon slot (button, chip, field, FAB, menu, list, nav, search) | Icons wrapped in an element (`<span v-html>`, icon components) rendered at their `1em` attribute (14 px) and sat on the text baseline, 1 px low; without the `.wk-app` reset components were content-box | `icon-slot.css`: one zero-specificity contract that sizes any nested SVG to the slot's `--wk-icon-size` and centres wrappers; `base.css` gives every `wk-*` element border-box |
| 31 | WDatePicker, WTimePicker | The calendar/clock toggle icon was 8 px off-centre and had no hover/focus/pressed state | A 40 px round icon button centred on the 24 px slot (`margin: -8px`), state layers, 48 px target |
| 32 | Fields | 16 px side padding next to icons (M3: 12); with a leading icon the outlined label floated into the outline (struck through); a filled field showed an accent line at rest | M3 icon padding; the floated label shifts into the notch (`--_label-x`, RTL-aware); resting indicator neutral |
| 33 | Field labels | Descenders (g, j, p, q, y) clipped: `line-height: 1` with `overflow: hidden` | `overflow: clip visible` (horizontal ellipsis only) |
| 34 | WSelect, WCombobox | In shrink-to-fit layouts the field collapsed to the width of its value and truncated the label ("Top…") | Block-level popover anchor; WSelect renders a zero-height, `aria-hidden` copy of the label that gives the field its natural width |
| 35 | Multi-select WCombobox | The floated label overlapped the chips (it floats from the vertical centre, and chips make the field taller) | The label is pinned to its single-row position when chips are present |
| 36 | Fields with an error | Focused and unfocused looked identical (both 2 px) | Error at rest is 1 px in the error colour; focus thickens to 2 px |
| 37 | Checkbox, tabs, chips, menu items, select options, list items, nav items | Pressed feedback on **disabled** controls (the disabled checkbox box shrank; a press-drag selected its label) | Every `:active` rule excludes disabled; checkbox/radio labels are `user-select: none` |
| 38 | Checkbox, radio | No focus or pressed state layer; the unselected layer used the accent colour | M3 layers: on-surface when unselected, accent when selected; focus 10 %, pressed 10 % (`--wk-state-*`) |
| 39 | WSwitch | Disabled + on looked like a faded enabled switch (blanket opacity) | M3 disabled colours for track, border and handle |
| 40 | WButton (WButtonGroup icon items) | A default slot that rendered only a `v-if` comment produced an empty label whose flex gap pushed the icon 4 px off-centre | `.wk-button__label:empty { display: none }`; WButtonGroup passes the default slot only with a label. An icon-only WButton also sizes an icon placed in its default slot |
| 41 | Connected WButtonGroup, WSplitButton | Inner corners rendered square: a 9999 px radius next to an 8 px one makes CSS scale every radius of the box down to ~0. The xl split button also never got its inner radius (selector typo) | Finite pill radius `calc(var(--_h) / 2)`; selector fixed |
| 42 | WButtonGroup | Overflowed phone screens | Never wider than its container: side padding gives way first (`min(var(--_px), 2.5vw + 4px)`), labels ellipsize as a last resort |
| 43 | WChipGroup (scroll row), WDataTable | As flex/grid items they widened the page instead of scrolling | `min-inline-size: 0` on the scroll regions |
| 44 | WGlassToolbar | Text buttons were theme-primary on the glass and a disabled one vanished on the dark tint | Text buttons inherit the glass foreground; disabled dims that colour |
| 45 | WDivider | **SSR hydration mismatch** for every unlabelled divider: the `v-if` comment inside a void `<hr>` is moved out by the HTML parser. A slot label was put inside an `<hr>` | Two template branches (the `<hr>` has no children); any label (prop or slot) renders a `div role="separator"` |
| 46 | WStepper | The error "!" was a hairline next to bold step numbers | Heavier glyph |
| 47 | Smaller gaps | `search.css` hover was not gated; the scaffold menu button had no pressed state and overrode `fill="none"` icons; the file-upload button and the data table's card-mode sort controls had no hover/focus/pressed | Fixed. Stories: raw `<button>`s replaced by WButton/WFab, `90vw` widths that overflowed phones replaced by `var(--sb-avail)`, the canvas root capped at the viewport |

### Follow-up (open items)

| # | Area | Symptom | Fix |
|---|---|---|---|
| 48 | React WCard | A clickable card with buttons in its actions slot nested interactive elements (a button inside a `role="button"` root), unlike Vue | Ported the stretched-overlay pattern (§3.2); both adapters also gained `disabled`, locked by parity contracts |
| 49 | App-bar, rail and scaffold actions | No neutral icon-button colour; stories borrowed a private class | `color="neutral"` (on-surface-variant) on WButton |
| 50 | Stepper, snackbar host, chip remove, FAB menu, data-table sort, date-picker actions, file-upload remove, list quick buttons, search bar, theme-editor swatches, calendar | Missing hover, focus or pressed layers (the calendar's selected-day hover lost to an `:is()` rule) | Layers added; calendar layers are currentColor gradients that work on every fill. New completeness gate in `test/state-styles.test.ts` (it parses `:is()` lists) |
| 51 | WScrollProgress | With a `container`, the native scroll timeline still tracked the page; SSR decided on `CSS.supports` during setup | The native timeline is used only after mount and only without a container; SSR always emits the JS fallback |
| 52 | Outlined fields with a trailing action | The 12 px trailing padding never applied: the rule used `:last-child`, but the outline `<fieldset>` is the last child | Rule no longer depends on child order; action glyph 24 px, edge 12 px as in M3 |
| 53 | `component-meta.json` | `vue-component-meta` silently drops exposed names that are also props (WPopover `anchor`, WCombobox `open`, WSearch `open`) | The generator unions the SFC's `defineExpose` keys |
| 54 | WNavigationScaffold, WSelect, WPagination, WChipGroup, WStepper, WDatePicker, WTimePicker, WDataTable | **Hydration mismatch on desktop clients:** the server renders the compact layout, but `useWindowSizeClass` read `matchMedia` during hydration and rendered the expanded one | While a component hydrates, `useWindowSizeClass` reports the server's `compact`, then switches right after mount; plain client mounts still get the real size on the first render. `test/components/size-hydration.test.ts` hydrates all ten size-dependent components at 1440 px. React was already correct (`useSyncExternalStore` uses the server snapshot while hydrating) |
| 55 | Pagination, drawer at 390 px | Earlier listed as "not meant for phones" | Pagination fits (`FromTotal` story); the drawer is `min(360px, 100vw − 56px)` |


### Button shape, expansion panels and gesture precision

Gestures were checked with real touch input in headless Chrome (touchscreen emulation at 390 px)
as well as with jsdom tests. Each of the new tests fails against the code before this change.

| # | Area | Symptom | Fix |
|---|---|---|---|
| 56 | WButton (pill), WSplitButton, pagination, search bar | **Corner flicker on press and release:** the radius morphed from a 9999 px pill, and the overshooting `linear()` spring briefly pushed it past the target, so the corners jumped through about three shapes. Connected groups were spared because their radii are finite | Finite pill radius `calc(var(--_h) / 2)` everywhere a radius animates. Guard: `shape morphs` in `test/state-styles.test.ts` |
| 57 | Every touch surface (list swipe, sheet, drawer, snackbar, sliders, switches, magnifier, clock dial) | **Real touch drags died after the first few pixels.** On touch, the browser implicitly captures the pointer to the element under the finger (a headline, a thumb). When the surface captured the pointer itself, that child fired a *bubbling* `lostpointercapture`, and the surface's own handler treated it as "capture lost" and cancelled. jsdom never fires implicit capture, so no test saw it | `@lostpointercapture.self` (Vue) and a `target === currentTarget` check (React WSlider, WSwitch, WDialog). Verified in Chrome: a list row now follows the finger 10 → 244 px and archives; the slider reaches 80 instead of stopping at 25 |
| 58 | Bottom sheet (Vue and React) | A **mouse click on the header's close button did nothing**: `setPointerCapture` on pointerdown, on the header that contains the button, retargets the click to the header | No capture on a press that lands on a button, link or field; capture only once the motion passes the slop |
| 59 | List swipe, snackbar, drawer, sheet | 4 px start threshold for every pointer: a wobbly touch tap became a drag, and the surface jumped by the threshold when the drag began | Per-pointer slop `dragSlop()` (mouse 4, pen 6, touch 8); motion is measured from where the slop ended. A shared `createDragSession` (core) decides axis locking (the list swipe needs 1.2× more horizontal than vertical motion) |
| 60 | All swipe and drag surfaces | A second finger could restart, steer or end the gesture | One pointer owns each gesture (pointer id checked on move, up and cancel) |
| 61 | Swipe-to-dismiss and the sheet | Release velocity was taken from the last samples whenever they were, so a flick, a pause and a lift still counted as a flick. Two px of reverse motion as the finger lifted cancelled a swipe that was far past the threshold | `velocity(now)` uses only samples from the last 100 ms. Reverse motion cancels only when it is faster than 0.3 px/ms (`cancelVelocity`) |
| 62 | Drawer, sheet | The click that ends a drag could activate the nav item under the finger. The first fix, a window-level click blocker, swallowed an unrelated later click (it broke a WNavigationScaffold test) | `suppressNextClick(surface)` blocks only the next click on that surface and is released by the next pointerdown or task |
| 63 | WTabs, WCalendar flick | Short quick flicks were ignored (a fixed 48 px distance), any finger lifting ended the swipe, and `pointercancel` was not handled | `swipeIntent()`: at least 1.5× more horizontal than vertical, and either ≥ 48 px within 600 ms or a ≥ 24 px flick at ≥ 0.5 px/ms. Pointer ids are tracked and cancel resets the swipe |
| 64 | WSlider, WRangeSlider | Grabbing the thumb off-centre jumped the value under the pointer; a vertical page scroll that started on a slider changed it; `pointercancel` kept the half-dragged value; collapsed range thumbs always moved the raised one | The grab offset is kept (`grabOffset`). Touch waits for the slop: horizontal motion drags, vertical motion leaves the slider to the page, a tap jumps on release. Cancel reverts and emits no `change`. Collapsed thumbs are chosen by drag direction (RTL aware) |
| 65 | WSwitch, WGlassSwitch | A touch tap that wobbled 5 px became a short "drag", so the switch did not toggle **and** the click was swallowed. A second finger could steer the thumb | Per-pointer slop and pointer ownership. The thumb still tracks the finger's absolute travel because it sits under the finger |
| 66 | WGlassMagnifier, WClockDial | A second finger re-grabbed the lens or yanked the clock hand | Pointer ownership |
| 67 | All gesture surfaces | `touch-action: pan-y` / `none` blocked pinch-zoom (WCAG 1.4.4) | `pan-y pinch-zoom` / `pinch-zoom`, enforced by the `touch` gate in `test/state-styles.test.ts` |
| 68 | WFabMenu | **Corner flicker on open and close** (the bug of row 56, missed there because the guard only looked at rules whose subject is an animated shape): open, the FAB took `--_radius: var(--wk-radius-full)` (9999 px) on `.wk-fab-menu__fab`, which is a `.wk-fab` whose radius rides an overshooting spring. Traced per frame in Chrome: open, 16 → 28 px (the rendered maximum) in the first frame; closing, 28 → 0 (square) for ~150 ms, then a snap back to 16 | Finite radii: `--_radius: calc(var(--_size) / 2)`, `--_radius-pressed: calc(var(--_size) * 0.36)`. Now 16 → 28 → 16 px over continuous frames. A second guard in `test/state-styles.test.ts` fails on any state rule (open, selected, pressed, hover, `aria-*`, …) that sets a radius to `--wk-radius-full` or 9999 px, whatever its subject. The runtime sweep (403 stories, every element whose radius transitions, pressed and hovered) found no other component with the bug |
| 69 | Liquid Glass shapes cut out by a lens (WFabMenu glass actions) | **Faint square corners around every moving drop**: Chromium clips a backdrop filter to its own element's box and corners only. An ancestor's rounded `overflow: hidden` clip (the lens) clips it to its **box**, so the refraction showed the lens's square corners, unwashed, wherever the cut did not coincide with the map's own capsule. Neither moving the action by an offset in place of a transform, nor `isolation`, `contain` or `will-change` on the lens helped; a `clip-path` on the lens fixed the corners but made it the refraction's backdrop root (no refraction) | While the drop is cut out, it is frosted glass on a span of its own (`.wk-fab-menu__drop`, which takes the drop's box and corners per frame, so its backdrop filter follows them). The refraction fades in only from t = 0.92, when the cut is the whole capsule. Verified at 3× in Chrome, light and dark. WMenu's morph uses the same cut and may show the same artefact during its morph; it is left as accepted (open item) |
| 70 | WSnackbar, WSnackbarHost, WSnackbarQueue | **A message closed without a swipe left in place** (it only faded): the leave state was `translate3d(var(--_exit-x), 8px, 0)`, and `--_exit-x` is set only when a swipe dismisses the message. A `var()` with no value and no fallback makes the whole declaration invalid at computed-value time, so the transform was `none`. Found while giving the snackbar glass (a probe of the leave frames showed an identity matrix) | `var(--_exit-x, 0)`: the message now sinks 8 px as it fades; a swipe still carries it out sideways. Guard in `test/components/glass-feedback.test.ts` |
| 71 | Glass fields (WTextField and the field family) | **Hover light that never showed on pens, hybrid laptops and headless browsers**: the `[data-glass-hover]` rules sat inside `@media (hover: hover)`, which those devices fail although their pointer hovers (and createGlassTouch only sets the attribute for a mouse or pen hover anyway). Found with a probe of the hover state (`::before` opacity 0) | The attribute rules left the media query (the attribute itself is the hover test); the plain `:hover` background reset stays inside it. Guard in `packages/vue/test/components/glass-form.test.ts` (*hover never sits behind (hover: hover) alone*) |
| 72 | Glass checkbox, radio, rating, OTP, scroll field (review of row 71's work) | **Four gaps**: (1) the checkbox and radio glass hover still sat in `@media (hover: hover)`; (2) the press lens keyed off `:active` only, which iOS Safari does not reliably apply to a label under a finger; (3) the OTP and scroll-field error wobble hung on the error class, so it also played on load; (4) a stray `}` from a scripted edit closed `checkbox.css`'s layer early, which no test caught and which stopped Vite loading the styles | (1, 2) `useGlassTouch` (`swell: 0`) on the label or star; the rules read `[data-glass-hover]` and `:is(:active, [data-glass-press])`. (3) `useGlassWobble` sets `--wobble` only when an error appears. (4) `test/styles-structure.test.ts` now checks every component stylesheet and `preferences.css` is balanced, with all rules inside a layer. Guards in `glass-form.test.ts` (Vue and React) |
| 73 | WRating (every mode), WScrollField, dark-glass controls | **Rating**: the page's `box-sizing: border-box` squeezed each star item (32 px with 8/2 px padding): the outline star shrank to 28 × 32 under the 32 × 32 filled copy (a doubled, offset star), the item was 32 px tall instead of the 48 px target (stars hung out of the glass capsule), and a half fill (a % of the padded box) ended 2 px off the star's middle. **Scroll field**: the moving value turned grey and jumped to the band colour on settling; on dark glass and in error the input's text colour beat the moving rule, so the value showed twice while moving; the wheel's focus ring was a hard-coded `secondary`, not the focus token. **Dark glass**: every control kept the theme's dark focus ring | Rating: `content-box` items and a `.wk-rating__star` box per star holding the outline, the fill and the press lens; the ring hugs the star. Scroll field: a clipped copy of the rows in the band (the outer rows masked there), a moving rule at four classes, the focus token; glass adds a magnifying lens and a drum. Dark glass: one `--wk-focus-ring-color` rule in `glass.css`. The glass wheel no longer scales on a press (the press swell re-rendered the refraction every spring frame; long frames per drag 3–7 → 1–2). A DOM sweep of all 426 stories (empty content boxes, children spilling from flex boxes, squeezed icons, checked against the old rating) found nothing else. Guards in `glass-form.test.ts` |
| 74 | Review of every glass story (45) and every form-control story (123) | Glass range slider error: a 1 px red ring on the track showed only as bracket-like caps past the knobs. Dark-glass scroll field: focus selected the value in the platform's solid blue block. Stories: Chip and FAB menu "Glass (dark)" sat on the pale backdrop (white text on grey glass); Range slider "Minimum distance" and Slider "Stepped" reused the Playground's value outside their range (thumbs pinned at the end); the Search stories had no width (the full-screen bar shrank to its text); every start-aligned grid or flex readout collapsed to 0 px (Storybook's `contain: inline-size`) and broke at every space | Error tints the unfilled glass track red; the selection is a soft tint of the lens; dark stories switch to the dark backdrop; the stories carry their own in-range values and a width; readouts stretch to their container (`preview.css`). A probe of all 426 stories finds no collapsed readout |
| 75 | Open items after row 74 | **Dark glass**: the slider's, range slider's and switch's messages were the theme's dark red on a dark backdrop, the range slider's error fill dark red, the date range picker's group message dark red with no backing (its root had no glass class), the button group's error outline dark red. **File upload**: the glass buttons' hover sat behind `(hover: hover)` (no hover on pens and hybrid laptops), and a disabled Browse still took hover. **Focus rings**: carousel, glass alert, glass magnifier, glass switch, glass slider and time panel rings hard-coded a colour and width, so themes and the dark-glass ring missed them. **Wavy circular progress**: a fixed 14 px wavelength folded a thick stroke into a jagged band, its 12 straight segments per wave showing corners. **WSwitch**: support text was `hint` where every other control says `helper` | Dark-glass support text and error marks in the light tone; the date range picker and button group resolve their glass; the file zone's buttons hover by its `[data-glass-hover]` (state-styles allows a `:hover` gated by that attribute); every `:focus-visible` outline uses the focus-ring tokens (guard in `test/state-styles.test.ts`, two deliberate exceptions); core `wavyRingWaves` scales the wavelength with the stroke (unchanged at 4 px) and the ring samples 24 points per wave with round joins, in Vue and React; `WSwitch helper`, `hint` kept as a deprecated alias. New story *Data/Form → Every control (glass)* and *(glass, dark)*, which found the dark-glass defects |
| 76 | WNavigationBar, WNavigationRail, WPopover, WTooltip (open item after row 75) | No glass mode: the four ignored the site-wide setting and had no `glass` prop. Found while shooting the new *Popover / Glass (dark)*: the checkbox labels and boxes kept the theme's dark on-surface on the dark wash | All four take `glass` and follow the site setting (liquid-glass.md §20). The bar is a floating capsule and the rail an inset panel, and both are surfaces. The popover and tooltip are floating layers that fade through their painted parts, not the host. Dark popover content flips its content tokens to white, with the lightened primary computed on the glass to avoid a cycle. The eight components built on `WPopover` pass `glass: false`, so a glass menu or select never gets a second panel; a source scan and a runtime WMenu check guard it. Shots `docs/_shots/f21-*`; tests `glass-nav-layers.test.ts` (21) |
| 77 | WSplitButton, WButtonGroup (connected), glass buttons | **Uneven rim on the glass split button**: the glass took one radius for the whole shape, but the segments have a large outer and a small inner corner, so the refraction band and rim were drawn for the wrong corners (thick at the inner ones, thin at the outer). A pressed glass button also morphed its corners and broke the pair's shared edge | Per-corner radii end to end: core `CornerRadii` / `roundedRectPath` / `radiusFromCorners`, and `roundedRectBorder` picks the radius per quadrant (physical corners, so RTL is safe; four equal corners stay a number, the old fast path). `WGlass radius="auto"` observes the host's four corners (Vue and React, parity). A pressed glass button keeps its resting corners. Tests `glass-corners.test.ts`, Vue `glass.test.ts`, React `glass-refraction.test.tsx` |
| 78 | WTabs `glass` (*Tabs / Glass*) | **The lens jumped on a click**: with `items` passed inline, every parent render made a new array; a deep watch on `items` then called `remeasure(true)` and snapped the lens back while it was travelling. *Glass, vertical* and *Glass, align* pass a constant array, so they were fine | `WGlassTabs` watches a content key of the items (value, label, icon, badge, disabled), not the array identity. Tests in `WGlassTabs.test.ts`: inline items still let the lens spring, and only a real change (renamed, added) remeasures |
| 79 | WTabs, WGlassTabs, WSwitch (Vue and React) | Only a convex glass: the lens and the switch bubble always magnified | `glassCurvature` (WTabs, WSwitch) / `curvature` (WGlassTabs): `convex` (default) or `concave`, a dish built from the material path (`curvature: 'concave'`, thin, clear, no tint) that shrinks what is under it. The tabs' lifted copy scales by 0.9 instead of magnifying, and the resting pill is sunk; the switch's bubble is lit from below and its resting knob dimpled. Not the edge-magnify `surface="concave"`, which samples past the edge. Stories *Tabs / Glass, concave*, *Switch / Glass, concave*; parity case added |
| 80 | WSelect, WCombobox on glass | **An opaque menu under a glass field**: both pass `glass: false` to WPopover (no panel in a panel) and paint their own surface, but `listbox.css` had no glass rules, so the list was the flat M3 panel with a grey highlight | A glass field's list opens on a frosted panel (`.wk-select__popover--glass`, `--glass-dark` with white text and a lightened selected row): blur 24 px, the thick wash, 24 px corners, rows inset 8 px with 12 px highlights, as the search's and the glass menu's. Reduced transparency and more contrast make it opaque, as the search panel. The calendar and clock stay opaque by design. New stories *Select / Glass*, *Combobox / Glass* (each also dark) |
| 81 | WCard, WDialog with `glass="dark"` in the light theme | **Content unreadable on dark glass**: only the card's title and the dialog's text turned white. A field's value and helper, an unselected chip, a switch label and text and outlined buttons kept the theme's dark tokens | The content tokens flip to white on dark glass, as a dark glass popover's: `on-surface`, `on-surface-variant` at 78 %, outlines, and primary lightened (mixed on the host, read on the content, so no cycle). The glass layer is skipped. Story *Card / Glass, dark content* |
| 82 | Forced colours: glass card, dialog, popover, menu, tooltip, floating toolbar; concave switch | **Two lines round glass surfaces**: the host got its forced 1 px border and so did the glass inside it (row 76's surfaces too, contrary to liquid-glass.md §20). The concave knob's dimple, painted on a part that opts out of forcing, survived on the system-coloured knob | The glass inside a bordered host drops its border (one edge, as for chips, alerts and snackbars); the concave knob is flat. Checked in headless Chrome with emulated forced colours (card border 1 px, layer 0 px) |
| 83 | `npm run build` (Vue) | **The build failed** at `vue-tsc -p tsconfig.build.json` after the glass rating rework (rows 73–74): WRating's capsule props widened `radius: 'auto'` to `string` and passed `tint` as `GlassTint \| null`. `npm run typecheck` (the test config) did not report it | `radius: 'auto' as const` and `tint: glassTint.value ?? undefined` (the layer only renders with a tint). Build clean; the two CSS bundles are byte-identical |
| 84 | WTabs / WGlassTabs `glassCurvature="concave"` (review of row 79) | **The lifted dish looked broken**: it grew 8 px past the tab like the dome, but the list pads 4 px, so it overlapped the bar's edge and its minifying lens pulled that edge in as a second line inside it. The copy shrank twice (≈ 0.87). It cast the dome's drop shadow and a press swelled the bar, against the sunk look. In the story both bars shared one selection and carried no visible label. Under `prefers-reduced-motion`, the new concave press rule outranked the reset | The dish settles 2 px into the tab (`CONCAVE_GROW`), laid out at rest size so it only scales down, with a 12 px band; the copy scales to 0.94 (≈ 0.9 overall); the lifted dish keeps the resting pill's inset shading (dark values on dark glass); a press sinks the bar to 0.98; the media reset is `.wk-glass-tabs.wk-glass-tabs--pressed`. Story: captions, one model per bar. Measured lifted: 5.9 px inside the bar. Tests in `WGlassTabs.test.ts` and `glass-unification.test.ts`, each mutation-checked |
| 85 | Concave glass: WTabs / WGlassTabs lens, WSwitch bubble; disabled glass WCard | **The refraction came in late**: the concave dish is layered glass (a material), which refracts on an inner layer. The tabs lens faded with `opacity: var(--_lift)` and the switch bubble with an opacity transition; an opacity below 1 makes the glass a backdrop root, so the inner layer refracted nothing until the fade had fully ended. The dish showed the content unbent for about 400 ms (tabs) or 183 ms (switch), then snapped into glass. A disabled glass card (a material by default) dimmed its glass to `opacity: 0.7` and went flat for good | The layered glass stays opaque and its painted parts fade: the refraction layer and `::after` by opacity, the rim, sheen and grain by `filter: opacity()` (WGlass owns their opacity). The concave bubble's shading moved to `--_drop`. Reduced transparency and forced colours draw no refraction layer and paint on the glass itself (opaque surface, forced edge), so there the whole glass fades again. Under reduced motion the bubble's parts cross-fade in 150 ms with it. Measured at fade 0.95 against 1: tabs mean 6.2 → 0.65, switch 13.7 → 0.81; at rest, the lens or bubble shown and hidden are pixel-identical in light, dark, reduced transparency and forced colours. Tests in `glass-unification.test.ts`, each mutation-checked |
| 86 | WTabs / WGlassTabs glass, reduced transparency (both curvatures) | **The selected label vanished while lifted**: reduced transparency gives the glass an opaque background, and the lifted lens (z-index 3) covered the tinted copy that clear glass shows through. The copy sits inside the bar's glass, an isolated stacking context, so no z-index on it can lift it over the lens. Found while checking the new bubble sizes (`glassBubble`), at every size. | Under reduced transparency the lens is not drawn: the resting pill (a tint) stays at full opacity and takes the lens's scale (`--_sx` / `--_sy`, so its lifted size under reduced motion too), under the magnified label; the concave shadow, which repeats the pill's shading, is hidden (`glass-tabs.css`). Test: `WGlassTabs.test.ts` (opaque glass). |
| 87 | WTabs / WGlassTabs `glassCurvature="concave"` at rest (user report) | **A line under the resting bubble**: the concave resting pill was drawn as a dish sunk into the bar, with an inset shade above and a 1 px white lip below. Before the lens was lifted, the lip read as a stray line under the selection, unlike the convex pill | The resting pill is the same soft capsule for every curvature. Only the lifted dish keeps the inset shading, fading in with the lift. Under reduced transparency the concave shadow shows again, since the pill no longer carries the shading. Checked in Chromium (pill `box-shadow: none` at rest, all six bubble-size bars). Test in `glass-unification.test.ts`, mutation-checked |
| 88 | Glass saddle maps (found while building `saddle-inverse`, §23) | **The corner transition smeared.** Scaling the map's x and y push components by their own axis turned the push sideways along the rim round every corner (tangential up to 0.29 against a bend of 0.38 on a 160 × 64 lens): where convex met concave the rim twisted instead of blending | The bend now follows the rim's direction, `x·nx² + y·ny²`, and the push stays on the normal, falling smoothly from inward to outward through zero at the corner diagonal (tangential ≤ 0.01). Default maps are byte-identical. Core test in `glass.test.ts`, mutation-checked |
| 89 | WGlassTabs lens during a fast drag (user report of glitches moving the bubble) | **The glass was drawn above its laid-out size.** The speed stretch multiplied the lift's growth scale, so at the peak of a flick the backdrop-filtered lens was drawn 1.069 × its layout — an upscaled backdrop-filtered element, its rim blurred into a halo and its refraction map smeared, exactly while the bubble moved fast | `lensDragScale` (core glass): along the bar the stretch shares the growth's layout budget instead of adding to it, so the drawn scale tops out at the laid-out size (measured 1.000 at the flick's peak; the cross axis never upscales, the stretch only narrows there). Core test in `glass-bubble.test.ts`, drag test in `WGlassTabs.test.ts`, mutation-checked |
| 90 | WGlassTabs `curvature="saddle"` over text, and `curvature="concave"` (user report) | **The saddle duplicated the neighbouring labels into its rim, and the concave dish bent far less than the saddles.** The saddle's convex side bends inward, re-sampling what lies further inside the lens; over the neighbouring labels that pulls smeared glyph clones into the rim ("Recent**s**"). `saddle-inverse` read clean only because its inward side crosses the bar's bare edges, where there is nothing to duplicate. The concave lens drew 80 × 35 against the others' 110 × 62 (its own `inset` bubble default) with a map scale of 17.2 against 41.6 (thickness `thin`, bezel 12) — about 40% of the bend reach | The saddle's convex axis is damped to `SADDLE_CONVEX = 0.75` (swept in the browser over a photo wallpaper: 1.0 duplicates the glyphs, 0.5 reads weak), so `saddleAxes` returns `[0.75, −0.85]`; the concave axis keeps its full `CONCAVE_REACH`. The tabs' concave material is `regular` with bezel 16, and the bubble default is `outset` for every curvature; the concave copy still minifies and the switch keeps its thin material. Core test in `glass-material.test.ts` (pinned numbers, not the imported consts), component tests in `WGlassTabs.test.ts` and `glass-unification.test.ts`, mutation-checked |
| 91 | WGlassTabs `curvature="saddle"`, the corners of the lifted lens over a crisp backdrop (user report: the corners must blend as smoothly as `saddle-inverse`'s) | **The rim round the ends mirrored the wallpaper in banded arcs.** The §23 map fix made the corners geometrically smooth, but the saddle composes two displacements in one filter — the whole-surface lens zoom, then the rim bevel — and along the convex side their pulls sum past 1 px per px (zoom 1.05 ≈ 0.95, the bevel ~11 in its first pixel): the composed sample position retreated across the outer ~13 px of the rim and mirrored the backdrop (the system bevel's deliberate edge fold, swallowing the whole band once the zoom joins it). Measured on a rings-and-spokes board: the rim broke the rings into a comb pattern | The saddle's bevel maps now carry `contract` (`axesContract`): the convex side's pull is capped in the painter so the composed mapping keeps a local scale of `FOLD_MIN_SCALE` (0.25, the ray-traced path's `minScale`) — the sample position strictly rises inward at every rim angle, energised included, per dispersion channel. The concave side is untouched and maps without `contract` are byte-identical. Core tests in `glass.test.ts` (composed-map walk; guard off fails), mutation-checked |
| 92 | WGlassTabs `curvature="saddle"`, the corners and the across rim (user re-spec, settled with iOS 26 Beta 5/6 screenshots: the bar's edge lines must *wrap outward* around the top, bottom and corners) | **The across rim bent the wrong way.** The concave across optics sample outward, pulling the bar's edge — outside content — in toward the centre (a line at source y 10 displays at y ≈ 11): whatever the corner blend did, the lines near the ends always pinched inward, and the flat-window pass made the corners read dead. The user's reference wraps the lines around the rim instead | `saddle` now bends **convex along both axes**: `saddleAxesOutward` returns `[0.75, 0.75]` (`SADDLE_ACROSS`), the across rim byte-equal to `saddle-inverse`'s approved wrap, the bend uniform round the rim (no corner crossing — the gradual transition), both convex axes fold-capped, the copy scales unchanged. `WGlass saddle-corner="outward"`; `saddle-inverse` keeps `saddleAxes` byte-identical, as does every map without the option. Core tests in `glass.test.ts` (byte-equal wrap, magnifying ends, uniform bend, fold walk), mutation-checked |
| 93 | The Glass lab story (new), the refraction rendered nothing (lab probe) | **The glass showed only its own shading — the stage's rods never refracted.** The story centred the glass with `translate(-50%, -50%)`, and a transformed element is a Chromium *backdrop root*: its inner `backdrop-filter` composited only the glass's own (empty) content instead of the stage behind it, so the whole chain rendered dead. The same session also proved a second silent killer: a multi-image displacement chain displaces nothing when its feImages do not cover the filter region (inset feImages zeroed the chain in a minimal repro) — the maps are now padded and every feImage covers the region (§26 of liquid-glass.md) | The lab positions the glass with `calc(50% − w/2)`; the rule is documented as a hard constraint — never position or transform a glass root. Core maps build at `size + 2 · glassPad(w, h, bezel, blur)` with `MapOptions.offset`, feImages at the region's origin in both adapters; `rimBends` (eight per-rim sign controls) shipped with the lab. Core tests in `glass.test.ts` (rim-bend maps, five tests), the vue and react glass suites re-aimed to padded coordinates, mutation-checked |
| 94 | Glass tabs, keyboard navigation (user report) | **The glass bubble never moved when switching tabs from the keyboard — the target tab simply became active.** At rest the lens glass is transparent (`opacity: var(--_lift)`, 0; the resting pill shows), and a mouse click only reads because `onTabClick` lifts the lens, lets it spring across and drops it; a keyboard selection (and a panel swipe) changed the model alone, so the lens sprang across invisibly | `liftForTravel` (the click's lift-travel-drop, reduced-motion exempt) is shared: keyboard selections — arrows, Home/End with automatic activation, Enter/Space in manual mode, only when the selection actually changes — and touch-panel swipes lift and drop like clicks; focus-only arrow moves (manual activation) and an Enter on the selected tab stay still. `WGlassTabs.test.ts`: keyboard travel mirrors the click-travel test; the manual and reduced-motion guards pin the no-lift cases |

New component: **WExpansionPanels / WExpansionPanel** (Vue). M3 expansion panels (Material
Design 3 has no accordion component; this follows its list and card guidance plus the WAI-ARIA
accordion pattern): single, multiple and mandatory modes; connected or separated groups; elevated,
filled and outlined variants; standalone panels; heading levels; subtitle, icon and action slots.
The header is a real `<button aria-expanded>` inside a heading, and the open/close animation
animates grid rows with a reduced-motion fallback. Disabled panels dim like disabled cards. The
inset focus ring and forced colours are covered.

Corrections to the first pass: the badge's −10.4 px offset was a measurement artefact (the
wrapper, not the glyph); the RTL button-group finding is resolved; pagination and the drawer at
390 px are fixed (#55). A **stuck-after-release** sweep (real mouse press, release, move away,
compare computed styles, `::before`/`::after` opacity, `data-pressed` and `:focus-visible` after
900 ms) found nothing stuck. Its only diffs were expected: a sorted column, a menu left open, and
`:focus-visible` caused by the probe pressing Escape.

Checked and kept as designed: menus and listboxes move focus/the active option on `pointermove`
instead of styling `:hover`; the M3 Expressive slider handle narrows on press and has no hover
layer; FAB glyphs (the "add" path fills 14 of 24 units) are correctly sized; the search bar has a
hover layer but no pressed layer (pressing it focuses the input); WDataTable rows have hover only,
because `row-click` is a documented pointer shortcut and rows are not focusable (in `grid` mode the
focused row gets the focus layer).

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
  hovers after a tap. Now enforced by `test/state-styles.test.ts` (brace tracking; a grep cannot see
  nesting). The first manual sweep had missed `search.css`.
- **Mouse-only events:** there are no `mouseenter`/`mousedown`/… handlers in either adapter; pointer
  events are used everywhere.
- **RTL arrow keys:** every horizontal roving widget flips arrows in RTL (`navigationIntent(key, orientation, rtl)`).
  WGlassMagnifier's arrows are spatial (they move a lens) and are correct as they are.
- **Timers after unmount:** the remaining un-cleared timeouts only set flags, emit (a no-op once
  unmounted) or focus a null-checked ref.

## 5. Numbers
- Tests: **927 → 1459 → 1546 (contract review) → 1636** (with WRangeSlider, multi-select WCombobox and WSearch) **→ 1704** (state and positioning review) **→ 1766** (open-items follow-up, 82 files) **→ 1864** (button shape, expansion panels, gesture precision; 85 files) **→ 2142** (Vue component gap review: six components and the new variants; 93 files) **→ 2211** (Vue API review: props, slots, emits; 94 files) **→ 2492** (12 directives and 11 gap components; 111 files) … **→ 4013** (glass FAB and FAB menu) **→ 4066** (glass chips, alerts, snackbars and range slider; 152 files) **→ 4253** (glass form controls, navigation bar and rail, popover, tooltip; 156 files) **→ 4311** (per-corner glass, convex and concave tabs and switch, glass option lists, dark-glass content, forced-colour edges; 157 files, parity 138) **→ 4338** (glass bubble sizes for tabs and switch, the opaque-glass tabs label; 158 files, parity 141) **→ 4348** (the saddle tab bubble, a plain resting pill, larger outset; parity 142) **→ 4350** (the inverse saddle, saddle corners that blend through zero; parity 142) **→ 4355** (the drag upscale fix and its tests; parity 142) **→ 4355 still** (the saddle and concave tuning, §25 of liquid-glass.md: existing tests re-aimed, `glass-unification.test.ts`'s concave assertions with them; parity 142) **→ 4359** (the saddle's composed corner fold and its guard, §23; four core tests) **→ 4363** (the saddle's corners reach outward per the user's re-spec, §23; the `saddleCorner` prop; parity 142) **→ 4374** (per-corner rim-bend signs, the glass lab and the padded filter region, §26–§27 of liquid-glass.md: five core tests, the padded maps re-aimed the vue and react glass suites, the lab story audited; parity 142) **→ 4374 still** (the tabs' liquid-glass gallery story — every glass curvature, orientation and bubble size on one page — and the saddle docs re-aimed: `saddle` is convex from every direction with the edge lines wrapping outward, `saddle-inverse` the classic concave-along/convex-across saddle; parity 142) **→ 4380** (a keyboard selection and a panel swipe travel like a click — `liftForTravel`, audit row 94; two WGlassTabs tests, 59 in the file). This includes the story-audit tests, 163 DOM-less SSR tests and the regression suites.
- CSS: 175.06 kB → 179.13 kB → 183.73 kB → 191.93 kB → 195.69 kB → 201.58 kB (29.4 kB gzip) → 225.01 kB (32.95 kB gzip) → 251.86 kB (36.86 kB gzip) … → 424.10 kB (61.54 kB gzip) → 428.36 kB (62.06 kB gzip) → 428.22 kB (62.05 kB gzip), still byte-identical between `wavekit-vue.css` and `wavekit-react.css`.
- Typecheck and build: clean.
