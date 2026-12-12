# Glass scenario review: every layout a glass component can take (December 2026)

The [states review](./glass-states-review.md) went state by state (rest, hover, focus, pressed,
disabled…). This review goes **scenario by scenario**: every prop that changes a glass component's
layout (orientation, size, variant, multiline, full screen, groups, pickers, alignment), each
combined with `glass` and checked in Chrome (light, dark, RTL; mouse, touch, keyboard). It started
from vertical glass tabs, which did not exist: `WTabs glass` stayed opaque when vertical.

Sources: Apple HIG [Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars)
(visionOS: the tab bar is always vertical, floating glass at the window's leading side) and
[Toolbars](https://developer.apple.com/design/human-interface-guidelines/toolbars), the HIG
materials guidance (no glass in the content layer; controls such as sliders and toggles only while
active), and the iOS 26 behaviour of sheets (inset glass at partial height, opaque at full height).

## 1. The matrix

| Component | Scenario | Before | Now |
| --- | --- | --- | --- |
| `WTabs` / `WGlassTabs` | `orientation="vertical"` | Opaque (glass dropped silently) | Vertical glass column on the leading side (§2) |
| `WTabs` glass | `swipeable` (default on) | Lost: panels stopped swiping on touch | Carried over (§3) |
| `WTabs` glass | `align` (default `start`) | Lost: the bar jumped to the centre when glass turned on | Carried over: start, center, stretch (§3) |
| `WTabs` glass | `variant="secondary"` with icons | Icons stacked (the opaque bar puts them inline) | Inline, as the opaque bar (§3) |
| `WTabs` glass | `size` | Not mapped | Still not mapped, by design: the glass tab bar keeps its own heights (62 px stacked, 48 px inline) |
| `WSlider` glass | `size` md / lg / xl | The knob grew with the track (156 × 104 px at xl) and hid the value | At most 48 px along the track: an upright handle (§4) |
| `WSlider` glass | value bubble while dragging | Overlapped the swollen lens (by 22 px at xl) | Clears the lens at every size (§4) |
| `WTextField` | `multiline` (every variant, glass or not) | The label overlapped the first line of text | Fixed (§5) |
| `WDatePicker`, `WTimePicker`, `WTimeInput` | `glass` | Worked only as an undeclared attribute (no types, docs or tests) | Declared prop, passed to the field |
| `WDateRangePicker` | `glass` | A stray `glass=""` on the root; the fields never got it | Declared prop, passed to both fields |
| `WButtonGroup`, `WSplitButton` | `glass` | No prop: only a provider could make them glass | A scope for every button they render or slot, and the split button's menu (§6) |
| `WMenu`, `WDialog` | a glass button as `activator` | Lost its glass whenever the menu / dialog was glass | Keeps it (§6) |
| `WDialog` | `fullscreen` | Edge-to-edge glass | Opaque (§7) |
| `WTextField`, `WSelect`, `WCombobox`, `WNumberInput` | docs | `variant` had lost its description (the `glass` prop was inserted between it and its comment) | Restored |
| `WToolbar` | vertical, docked, vibrant × glass | Correct | No change |
| `WCard` | horizontal, interactive, disabled × glass | Correct | No change |
| `WSwitch` | vertical, outset, every size × glass | Correct (the vertical outset knob mirrors the horizontal one exactly) | No change |
| `WButton` | every variant × size, square, icon-only × glass | Correct | No change |

`WRangeSlider` still has no glass (open, as before).

## 2. Vertical glass tabs

Modelled on the visionOS tab bar: a glass column on the leading side of the panel (it moves to the
right in RTL), `aria-orientation="vertical"`, ↑/↓/Home/End move (←/→ are left to the page, as in
`WTabs`), and the lens slides and stretches along the column.

- **Geometry is axis-neutral.** Each tab is measured as a box along the main axis; `paint()` maps it
  to the physical `--_lx`/`--_lt`/`--_lw`/`--_lh`, and the lens's stretch and squash swap axes. The
  pill, its shadow and the lens use `translate(x, y)` instead of `translateX`.
- **Drag.** The drag session runs on the y axis; a sideways swipe across the column is left to the
  page (`touch-action: pan-x pinch-zoom` on the list), as a vertical swipe is for a horizontal bar.
- **Corners.** A stadium (radius 999) cuts the lens's corners on the first and last rows of a column.
  The bar's radius is concentric with the lens instead: lens radius + the 4 px padding (24 px
  inline, 31 px stacked).
- **Rows.** Inline rows are 40 px high and as wide as the widest (at least 96 px), icon and label
  start-aligned; switching orientation at runtime cancels a press and rebuilds the drag session.

## 3. What the glass bar now keeps from `WTabs`

With the site-wide switch, any `WTabs` can become glass. Glass is a material, not a layout, so the
switch must not change what the bar does or where it sits:

- **`swipeable`** (on by default in `WTabs`): a horizontal touch swipe on the panel moves to the next
  or previous tab, mirrored in RTL; mouse drags never swipe; the panel gets
  `touch-action: pan-y pinch-zoom` only while swipeable. `WGlassTabs` has the prop too (default off,
  so a standalone bar behaves as before).
- **`align`**: `start` (the `WTabs` default), `center`, `stretch` (the bar fills the width with equal
  tabs; the lens and its magnified copy follow, as both are measured from the DOM). A standalone
  `WGlassTabs` stays centred, as a tab bar.
- **Secondary tabs** keep their inline icons unless `icon-layout` says otherwise.

## 4. Glass slider sizes

The glass knob was sized from the track: `1.5 × track + 12` along it, `track + 8` across. That is
right for the thin xs/sm tracks (36 × 24, 48 × 32 px) but on the M3 Expressive md/lg/xl tracks it
made a capsule up to 156 × 104 px that covered the end of the fill, which is the value it marks.

- Along the track the knob is now `min(1.5 × track + 12px, 48px)`; across it stays `track + 8`
  (4 px proud of each edge). On thick tracks it becomes an upright glass handle, like the M3
  Expressive handle; vertical sliders swap the two.
- The lens's bezel and depth now scale with the knob's **shorter** side (a bezel past half the short
  side would bend the whole lens): unchanged for xs/sm/md, smaller for lg/xl.
- The value bubble keeps its 8 px off the swollen lens (`+ 0.29 × knob`), above it or, when vertical,
  beside it.

## 5. Multiline labels

Not a glass bug, found by the glass matrix: in every multiline field the floated label sat inside
the first line of text (filled and underlined), the resting label sat on the second line, and the
outlined label floated 4 px above the outline.

- **Cause.** The multiline offsets were written when the label's containing block was the
  container. Since `.wk-field__body` became `position: relative` (the React foundation), they were
  measured from the body, which already starts below the container's padding, so the offset counted
  twice.
- **Fix.** In the body's frame: resting, the label is centred on the first line (`top: 4px` for a
  24 px line and a 16 px label); floated, it moves `-19px` to sit 1 px clear of the text (filled,
  underlined: the same spot as a single-line field's at md), or `-h / 2` onto the outline (outlined),
  at every size.

## 6. Scopes and surfaces

- **`provideGlassScope(local)`** (`composables/useGlass.ts`) re-provides the nearest config with
  `glass` replaced by a container's own prop, as `<WThemeProvider glass>` would: the container's
  buttons, from `items` or the slot, resolve it as usual (a button's own prop still wins; the
  no-glass-inside-glass rule still applies). `WButtonGroup` and `WSplitButton` use it.
- **A layer's surface reaches its panel, not its trigger.** Vue resolves `inject` along the rendered
  tree, so `WMenu` and `WDialog`, which render their `activator` slot themselves, passed their
  surface flag to the trigger too. A glass button that opened a glass menu lost its glass; one in a
  glass toolbar that opened an opaque menu would have gained it. The internal
  `GlassSurface` component (`utils/GlassSurface.ts`) now provides the flag to the panel alone. React
  already scoped it to the panel.

## 7. Full-screen dialogs are opaque

A full-screen `WDialog` covers the window edge to edge: it is the content layer, not a layer above
it. iOS 26 turns a sheet opaque when it expands to full height, and `WSearch` already dropped glass
in its full-screen view. It would also be the most expensive refraction map in the library (31 ms
at 800 × 600, rebuilt on resize). The basic, `size="full"` (inset, rounded) and sheet layouts stay
glass; the full-screen layout drops it, and its controls follow the site setting as on the page.

## 8. Tooling note

A long-running Storybook dev server once compiled every `glass` prop as `type: null` (a stale
cross-package type cache), so `<WToolbar glass>` arrived as `""` and stayed opaque, while tests and
the library build were right. Restarting the server fixed it. A guard test now checks that every
exported component's `glass` prop puts `Boolean` first at runtime.

## 9. Tests

`glass-unification.test.ts` (scenario coverage): the four pickers (local, site-wide, opt-out), the
`Boolean` runtime type of every `glass` prop, the multiline label rules, the dialog layouts, the
button group and split button scopes, the activator surface, and the tabs behaviours above.
`WGlassTabs.test.ts`: 8 vertical tests (aria and radius, lens rest and move, keys incl. RTL, drag, a
sideways swipe, a runtime orientation switch, the CSS).
