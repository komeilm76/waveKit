# Deep review: motion coverage, switch geometry and lifecycle fixes (December 2026)

A review of every Vue component after the RTL and depth batch. It had four goals: give WSwitch
sizes, a vertical orientation and inset/outset variants; find and fix bugs; optimize the existing
code; and add motion wherever a state change snapped instead of easing.

## 1. Method

Two headless-Chrome sweeps ran over all 295 Storybook stories.

1. **Style sweep.** For each story, the sweep:
   - checked overflow at 360 px;
   - recorded console errors;
   - checked focus visibility and touch-target sizes;
   - checked that overlays have motion;
   - snapshotted computed styles before and after hover, keyboard focus and clicks.

   A property that changed with no running transition or animation was flagged.
2. **Insertion sweep.** Up to ten controls per story were clicked. Visible nodes inserted within
   60 ms were flagged if neither they nor their five nearest ancestors were animating ("pop-in").

Every flag was then checked in Chrome by **sampling the property on every frame**. A value that
interpolates over several frames is fine; a single jump is a real bug. Most flags were artefacts:

- a `::before` filled with `currentColor` follows its parent's colour transition;
- the "missing" focus rings on `.wk-field__input` and `.wk-otp__input` are drawn on the field
  container or the active OTP cell;
- the calendar arrows are `v-show`-hidden in year mode, so they measure 0×0;
- lists inside a dialog panel ride on the panel's animation.

**Lesson:** a static "has no `transition`" scan, or a single before/after snapshot, over-reports.
Decide on per-frame samples.

## 2. Bugs fixed

| Bug | Cause | Fix |
|---|---|---|
| WMotion / WPresence exits threw `TypeError: 'emphasizedAccelerate' is not a valid value for easing` (3 stories) | `MotionController` passed WaveKit easing **names** straight to `element.animate()`; only the JS fallback resolved them | New `cssEasing(name)` in core `motion/easing.ts`. The fake `animate()` in the tests now rejects non-CSS easings the way Chrome does |
| A closed inline **WFabMenu** took the room of its hidden list (about 2× wider and taller than the FAB); three side by side overflowed a phone | The list was in flow, only `visibility: hidden` | The list is an overlay: `position: absolute` above the FAB, anchored to its inline end, `max-content` wide |
| **WThemeEditor** overflowed 360 px | Its `display: grid` containers used implicit `auto` tracks, which grow to the content's min-width | `grid-template-columns: minmax(0, 1fr)` on the root, layout, controls and groups |
| **WTabs** leaked a `ResizeObserver` per mounted tab bar | It was created in `onMounted` and never disconnected | Kept and disconnected in `onBeforeUnmount` |
| **WInfiniteScroll** could emit `load` after unmount | The follow-up `requestAnimationFrame` (and late `done()` calls) had no unmounted guard | An `alive` flag |
| **WPresence** staggered exits could fire after unmount | The stagger `setTimeout`s were never cleared | Pending exits are tracked and run immediately on unmount, so leaving elements still finish |
| Story-only overflows (number flow, edge-aware menu) | Fixed font size; `1fr` columns sized by content | `clamp()` font size; `minmax(0, 1fr)` columns |

The leak scan also checked every `ResizeObserver`, `IntersectionObserver` and `MutationObserver`,
every window/document listener, every `setInterval` and every `requestAnimationFrame` in
`packages/vue/src`. Only the items above were real. `WBreadcrumbs` uses `{ once: true }`, and the
other one-shot frames only touch refs.

## 3. Motion added

Every timing uses the existing spring tokens: effects springs for colour and opacity, spatial
springs for movement. Every spatial addition falls back to a fade under reduced motion, both
`prefers-reduced-motion` and `[data-wk-reduced-motion='true']`.

- **Colour blends:**
  - tree rows: selection and activation background, and the checkbox fill, with the check
    scaling in;
  - chip remove and list quick-action hovers;
  - active list-item content;
  - the data-table sort button;
  - breadcrumb links and the ellipsis;
  - timeline status dots;
  - the FAB foreground (the FAB menu swaps it when it opens);
  - nav-item icon and label colour;
  - the number-input stepper fading at min/max;
  - the switch halo colour and the outset thumb's elevation.
- **Enter motion for inserted content:**
  - **Tree rows** revealed after the first render slide down 6 px and fade in.
    `@starting-style` is gated on `.wk-tree--ready`, which is set in `onMounted`, so a page load
    does not animate every row.
  - **Calendar year grid**: fades in and settles 8 px.
  - **Switch check/close glyph**: pops in, using `@starting-style` on the swapped `<path>`.
  - **Nav bar label** in labels-only-when-selected mode: fades up through a Vue `<Transition>`,
    which adds no DOM and doesn't run on the first render.
- The search trigger's radius no longer appears together with the focus ring; it is part of the
  box.

Focus rings stay instant everywhere, on purpose: a ring that fades in reads as lag.

## 4. WSwitch: sizes, vertical, inset/outset

The geometry is now driven by variables, so sizes, orientation and variants compose:

| Variable | Meaning |
|---|---|
| `--_w` | Track length (border-box) |
| `--_h` | Track thickness |
| `--_knob` | Thumb box (`--_h` for inset) |
| `--_travel` | `calc(var(--_w) - var(--_knob))`, derived and never hard-coded |
| `--_dot-*` | Inset handle diameter: off, on, pressed |
| `--_icon` | Icon and spinner size |

The props:

- **`size`**: `xs` · `sm` · `md` · `lg` · `xl`. `sm` and `md` keep the M3 values.
- **`variant`**:
  - `inset` (default, M3): the thumb sits inside a tall track.
  - `outset`: a thin track with a larger, raised (elevation 1 → 2 while pressed) thumb that
    overhangs it. The track reserves the overhang with `margin-block`, so neighbours don't overlap.
- **`orientation="vertical"`**: the track stands upright and "on" is at the top, like a wall
  switch. It is not mirrored in RTL (the block axis has no direction). `touch-action` flips to
  `pan-x pinch-zoom`, so vertical drags belong to the switch.
  - No `aria-orientation`: ARIA does not allow it on `role="switch"`.

**Dragging.** The drag travel is **measured** at `pointerdown` as track length minus thumb length,
so custom sizes made with CSS variables drag correctly. Without layout (jsdom, `display: none`) it
falls back to a nominal table that mirrors the CSS. Direction (RTL, or −1 for vertical) is read
once at `pointerdown`. Before, `getComputedStyle` ran on every `pointermove`.

**Verified in Chrome.** All 14 size/variant/orientation combinations sit exactly 0 px off-centre
on the cross axis and flush at both ends. Real mouse drags work at every size, in LTR, in RTL and
vertically.

The defaults leave the DOM unchanged (`wk-switch wk-switch--md`), so Vue/React parity holds. The
React adapter has not yet got the new props.

## 5. Guards

- **`test/motion-coverage.test.ts`** (18 tests) pins each new transition, the gated
  `@starting-style` rules, their reduced-motion fallbacks, the FAB-menu overlay and the
  theme-editor `minmax(0, 1fr)` tracks.
- **`WSwitch.test.ts`** (+4):
  - classes only for non-default sizes, orientation and variants;
  - a vertical drag goes up for on and down for off, and a horizontal swipe is ignored;
  - travel per size and variant;
  - stylesheet geometry.
- **Behaviour tests:**
  - core `motion-engine` resolves a token easing for WAAPI;
  - WTabs disconnects its observer;
  - WInfiniteScroll doesn't load after unmount;
  - WTreeView becomes `--ready` after mount.
