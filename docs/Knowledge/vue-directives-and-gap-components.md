# Vue directives and cross-library gap components (December 2026)

> Scope: `@wavekit/vue` only. We compared our directives with Vuetify's set, and our components with
> the components every major library ships (Vuetify, MUI, Ant Design, Material 3). Then we built the
> missing pieces. React is out of scope; new components are Vue-only and add nothing to the
> parity-locked default DOM.

## 1. Directives

Before this work we had three directives: `v-ripple`, `v-motion` and `v-reveal`. Vuetify ships
click-outside, intersect, mutate, resize, ripple, scroll, touch and tooltip. We now have 12. The
plugin registers them all by default:

```ts
app.use(createWaveKit())                                 // all 12
app.use(createWaveKit({ directives: false }))            // none, import them one by one
app.use(createWaveKit({ directives: ['tooltip', 'click-outside'] }))
```

| Directive | Value / modifiers | What it does better than the naïve version |
|---|---|---|
| `v-click-outside` | handler or `{ handler, include, enabled }` | The **press must start outside**, so dragging a text selection out of a panel does not close it. `include()` adds elements that count as inside, such as the trigger and teleported children. |
| `v-intersect` | `(isIn, entries, observer)` or options; `.once`, `.quiet` | Uses `meetsInView` (§3): it ignores the observer's unconditional first callback and handles elements taller than the viewport. `.quiet` skips the initial "not in view" call. |
| `v-mutate` | `.attr .char .child .sub .once .immediate` | Options map one-to-one to `MutationObserver`. With no modifiers it observes everything. |
| `v-resize` | `(size, entry)`; `.window`, `.border`, `.quiet` | The handler runs in the next animation frame (one call per frame, latest size), outside the observer callback, so layout changes it makes cannot cause the "ResizeObserver loop" error. `.border` reports the border box; `.window` (or no ResizeObserver) uses the window size. |
| `v-scroll` | `(event, { x, y })`; `.self`, `.raf` | Window by default; `.self` listens on the element. Passive listeners; `.raf` throttles to one call per frame. |
| `v-touch` | `{ left, right, up, down, start, move, end }`; `.mouse` | Uses the core `swipeIntent` (distance **or** velocity, dominant axis) with the shared slop. `.mouse` also accepts mouse drags. Never blocks pinch-zoom. |
| `v-touch-hold` | handler or `{ handler, duration = 500, start, cancel }`; `.mouse` | Cancels when the pointer moves beyond the slop. **Swallows the click that follows a hold**, and keeps the held state until the 300 ms post-release reset, so a late synthetic click cannot fire. |
| `v-tooltip` | string or `{ text, placement, delay, … }`; arg `:top` / `:bottom-start` / … | Shows on hover (hover-capable pointers only), on keyboard `:focus-visible` and on long-press. Escape hides it. Links with `aria-describedby` (merged with the user's ids and re-added in `updated`). Positioned with core `position.ts`, flipping at the edges. |
| `v-drag` | `{ axis, bounds, grid, handle, onStart, onMove, onEnd }`; `.x`, `.y`, `.parent`, `.viewport` | Two-dimensional drag (the core `createDragSession` is single-axis) with per-pointer slop. Escape snaps back; arrow keys move 8 px (the grid step with `grid`), ×4 with Shift; bounds and grid snapping apply. `touch-action` keeps pinch-zoom (and the free axis scrolling for `.x`/`.y`). |
| `v-ripple`, `v-motion`, `v-reveal` | unchanged API | Rewritten on the shared directive state (`directives/env.ts`). Value changes are applied in `updated` without re-binding, so a ripple or animation in progress survives a re-render. |

**Shared rules for every directive** (`directives/env.ts`):

- State lives in a per-element symbol map. `unmounted` removes every listener, observer and timer; the
  story audit's leak check enforces this.
- **Theme and config come from the DOM, not `binding.instance`.** `binding.instance` is the component
  that *owns the template*, which can sit above the nearest WThemeProvider. Providers now register
  their root element (`providerRoots`), and `configFor(el)` walks up the DOM to find the right one.
  This matters for reduced motion and ripple colour inside nested providers.
- SSR: only `v-reveal` and `v-motion` implement `getSSRProps`, and they return data attributes or the
  initial pose (so content does not flash before hydration), never behaviour.
- Template modifiers are compile-time literals. A directive never needs to react to a modifier
  changing between renders; only the value can change.

**Deliberately not built:** `v-drop` (a wrapper over native HTML drag-and-drop). Native DnD has no
touch support on many mobile browsers and no keyboard model, so a thin directive would make the
inaccessible path the easy one. Drag-to-reorder belongs in a component with a keyboard-move mode
and live announcements; it stays on the candidate list (§4).

## 2. Gap components

We compared our 68 components with Vuetify's, MUI's and Ant Design's catalogues. Many apparent gaps
were already covered: Textarea and Password by WTextField, SpeedDial by WFabMenu, BtnToggle by
WButtonGroup, BottomNav by WNavigationBar, BottomSheet by `WDialog sheet="always"`, CheckboxGroup by
WCheckbox with an array v-model. These 11 were real gaps:

| Component | Pattern | Decisions worth knowing |
|---|---|---|
| **WAlert** | inline message, `info / success / warning / error` × `tonal / filled / outlined` | The role follows urgency: `alert` (assertive) for error and warning, `status` (polite) otherwise; `role="none"` for static lists of examples. The close button is a 48 px target; `v-model:open` and `close`. Success and warning use the colour roles added to the tokens. |
| **WBreadcrumbs** | `nav` › `ol`, `aria-current="page"` on the last item | Separators are CSS `::before` (custom text through `--wk-breadcrumbs-separator`), so screen readers never read "slash". The chevron mirrors in RTL. `maxItems` collapses the middle into a "…" button. Clicking it expands the trail **and moves focus to the first revealed link**, because the button disappears. |
| **WRating** | native radio group | Native radios give arrow keys, the form value and the screen-reader announcement for free. `half` adds a second radio per star, mirrored in RTL. Hover preview for mouse/pen only. `clearable`: clicking the checked radio fires no `change`, so the click handler clears it. `readonly` becomes `role="img"` with "Rating: 4.3 out of 5", which shows fractional averages that radios cannot. `color` sets the role through `--wk-rating-color`. |
| **WOtpInput** | **one** transparent input over `aria-hidden` boxes | Per-box inputs break SMS autofill (`autocomplete="one-time-code"`), paste, undo and screen readers (six "edit text" fields). One input with `maxlength` and the right `inputmode` keeps all of them. Characters are filtered (digits, or alphanumerics with `uppercase`). `complete` fires once. `mask`, `split` gaps, error and helper text linked through describedby. |
| **WNumberInput** | `role="spinbutton"` on `type="text"` | Avoids `type="number"`: the wheel changes the value while the page scrolls, values are locale-blind, and `e`/`+` are accepted. It accepts a decimal comma, clamps and rounds to `step` on blur or Enter, and supports PageUp/PageDown ×10 and Home/End. The − / + buttons have `tabindex="-1"` (the keyboard already has arrows), are disabled at the limits, and repeat while held (400 ms, then every 60 ms). A keyboard or AT click (`detail === 0`) steps once. |
| **WTimeline** | `ol` of events | States are `done`, `active` (`aria-current="step"`) and `pending` (hollow dot, dashed connector). `align="alternate"` zig-zags only in containers ≥ 560 px (container query) and stacks on phones. `horizontal`, `dense`, and slots for the item, dot and opposite side. |
| **WEmptyState** | media or tonal icon, headline, title, text, actions | `titleTag` (default `h2`) so the heading fits the page outline. The icon is decorative; media wins over the icon. |
| **WKbd** | nested `<kbd>` per key | `"mod+k"` is ⌘ on Apple platforms and Ctrl elsewhere. With `platform="auto"` it is resolved **after mount**, so server HTML (non-Apple) always hydrates without a mismatch. Symbols are `aria-hidden`; the visually hidden names ("Command", "Shift") are what screen readers hear. A space means a sequence ("g then i"). |
| **WAvatarGroup** | overlapping WAvatars, `role="group"` | `max` shows `max − 1` avatars plus a "+N" WAvatar whose accessible name is "and N more" (localisable through `surplusLabel`). WAvatar only exposes a name through `alt`, so the surplus avatar gets it through `alt`, not an outside `aria-label`. The slot vnodes are flattened, so `v-for` works. A ring in the surface colour separates the avatars. |
| **WInfiniteScroll** | sentinel + IntersectionObserver | Emits `load({ side, done })`: `done('ok')` loads again **if the sentinel is still in view** (short pages fill the screen), `'empty'` stops, `'error'` shows Retry. While loading it sets `aria-busy` and announces a polite status. `side="start"` keeps the scroll position when content is prepended (chat history). `mode="manual"` shows a Load more button. `height` makes it its own scroller and the observer root. `reset()` starts over after a filter change. |
| **WTreeView** | WAI-ARIA tree, flat rows | The rows are rendered flat with `aria-level`, `aria-setsize` and `aria-posinset`, not nested groups, which keeps the roving tabindex trivial and the DOM small. Keys: ↑/↓, → opens then enters, ← closes then goes to the parent (mirrored in RTL), Home/End, `*` opens all siblings, Enter/Space, type-ahead. `selectable="single" \| "multiple"` (checkbox affordance, `aria-multiselectable`). `load(node)` fetches the children of `children: []` nodes lazily, with `aria-busy`. |

## 3. Lesson: IntersectionObserver lies three ways

All in-view logic (directives, `useInView`, WInfiniteScroll, `v-reveal`) now goes through core
`dom/in-view.ts`:

1. **`isIntersecting` is true for any overlap**, including a single pixel row. "In view" usually means
   an amount.
2. **The first callback always fires**, even when nothing intersects. Treat it as a measurement, not
   an event (that is what `.quiet` is for).
3. **An element taller than the viewport never reaches a ratio of 0.5.** `meetsInView(entry, amount)`
   also counts "covers `amount` of the root", and `inViewThresholds(el, amount)` adds the matching
   threshold, so the observer actually fires there.

Test fakes must send `intersectionRatio`, `intersectionRect` and `rootBounds`; a fake with only
`isIntersecting` hides all three bugs.

Where "any overlap" *is* the right meaning, the plain observer stays. WLoadingIndicator, for
example, pauses its animation only when it is fully off-screen.

## 4. Still open / candidates

- Being built, in order, in [New components](./new-components.md): Img, Banner and SlideGroup (done),
  Footer, ColorPicker, MaskInput, CommandPalette (WKbd is a building block), Splitter, Tour and a
  drag-to-reorder list (see `v-drop` above).
- Not scheduled: PullToRefresh, QRCode.
- React ports of all 11 components and the 9 new directives.
