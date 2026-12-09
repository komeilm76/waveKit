# Vue component gap review (December 2026)

> Scope: `@wavekit/vue` only. We compared the component set and each component's variants with the current
> Material 3 (Expressive) catalogue, then implemented what was missing. React is out of scope: the
> parity suite still requires that default Vue output stays identical to React. New variants add
> markup and classes only when they are used.

## 1. Method

1. We listed every exported component and its variant-bearing props from the generated `component-meta.json`.
2. We mapped them against the 36 M3 component families (m3.material.io/components) and the
   M3 Expressive additions: loading indicator, toolbars, split button, button groups, FAB menu, scroll fields,
   XS–XL buttons, toggle-button shape morph, flexible app bars, rich tooltips and segmented lists.
3. For each family we classified it as **covered**, **missing component** or **insufficient variants**. Then we
   prioritised by how often apps need it, and by whether a workaround with existing parts was acceptable.

## 2. Coverage matrix (after this work)

| M3 family | WaveKit (Vue) | Status before → after |
|---|---|---|
| App bars | WAppBar (small / medium / large / center, scroll behaviours) | Insufficient → **subtitle + flexible two-line titles** |
| Badges | WBadge | Covered |
| Buttons (common, icon, toggle) | WButton | Insufficient → **toggle (`v-model:selected`) with shape morph, icon widths narrow/default/wide** |
| Button groups / segmented | WButtonGroup (standard, connected) | Covered (M3 deprecates segmented buttons in favour of connected groups) |
| FAB / extended FAB / FAB menu | WFab, WFabMenu | Covered |
| Split button | WSplitButton | Covered |
| Cards | WCard (elevated, filled, outlined, glass) | Covered |
| Carousel | none | Missing → **WCarousel** (multi-browse, uncontained, hero, hero-centred, full-screen) |
| Checkbox, radio, switch | WCheckbox, WRadio(Group), WSwitch | Covered |
| Chips | WChip, WChipGroup | Covered |
| Date pickers | WDatePicker, WCalendar | Insufficient (single date only) → **WDateRangePicker** |
| Time pickers | WTimePicker, WClockDial | Covered |
| Dialogs | WDialog (basic, sizes, full-screen sheet) | Covered |
| Divider | WDivider | Covered |
| Lists | WList, WListItem | Insufficient → **`variant="segmented"`** (M3 Expressive gap style) |
| Loading indicator | WSpinner only (circular progress) | Missing → **WLoadingIndicator** (morphing shapes, contained, determinate) |
| Progress indicators | WProgress (linear/circular, wavy) | Covered |
| Menus | WMenu | Covered |
| Navigation bar / rail / drawer | WNavigationBar, WNavigationRail, WNavigationDrawer, WNavigationScaffold | Covered |
| Scroll fields | none | Missing → **WScrollField** |
| Search | WSearch | Covered |
| Bottom sheets | WDialog `sheet` | Covered |
| Side sheets | none (WNavigationDrawer is navigation, not supplementary content) | Missing → **WSideSheet** (standard, modal, detached) |
| Sliders | WSlider, WRangeSlider | Insufficient → **sizes XS–XL, centred, vertical** |
| Snackbar | WSnackbarHost | Covered |
| Tabs | WTabs (primary / secondary) | Insufficient → **icons (stacked / inline)** |
| Text fields | WTextField | Covered |
| Toolbars | WGlassToolbar only (decorative glass) | Missing → **WToolbar** (docked / floating, standard / vibrant, FAB pairing, vertical) |
| Tooltips | WTooltip (plain) | Insufficient → **rich tooltip** (title, actions, persistent) |

## 3. What was built

### New components (6)

- **WLoadingIndicator:** seven M3 shapes morph through `morphRadii` (core `shapes/morph.ts`). It has default
  and contained styles, a determinate mode, and a pull-to-refresh story. With reduced motion it switches to a
  still, pulsing shape. `role="progressbar"` with a label.
- **WToolbar:** docked or floating, horizontal or vertical, standard or vibrant colours, an optional FAB, and
  hide-on-scroll. Arrow-key roving focus comes from the new `useRovingFocus` composable, which WGlassToolbar
  now shares.
- **WSideSheet:** a standard sheet is an in-layout `<aside>`; a modal sheet has a scrim, focus trap, Esc and
  focus restore. `modal="auto"` switches by window size. Also: detached style, back and close header
  actions, start or end side (RTL aware), and the width M3 recommends (256–400, default 360).
- **WCarousel:** the core `dom/carousel.ts` computes arrangements, masks and snapping for the multi-browse,
  uncontained, hero and full-screen layouts. It uses native scrolling. Items keep uniform slots and only
  their mask resizes through the keylines, applied each frame without re-rendering. The carousel is a
  labelled region with a focusable scroller; each item is a "slide" group. Arrow keys move one item
  (mirrored in RTL), Home and End jump to the ends, and previous/next controls are optional. Mice can drag;
  clickable items get a stretched button or link. Supports reduced motion (instant scrolling).
- **WScrollField:** the M3 Expressive scroll field. A wheel `spinbutton` with drag, wheel, keyboard (arrows,
  Page, Home and End) and type-to-enter input. Supports finite or looping ranges, small/medium/large
  (1–2, 3 and 4 digits), padding, suffix, a custom format and decimals, and several fields side by side
  (time, measurements).
- **WDateRangePicker:** start and end fields that you can type into, in a labelled group, plus a range
  calendar (WCalendar `range`). Each field shows its own error for bad format, an unavailable date, or an
  end date before the start. On desktop the popover commits once the range is complete; on phones a
  bottom sheet stages the range until OK. ISO values are submitted through `start-name` and `end-name`.

### Variants added to existing components

| Component | New API |
|---|---|
| WButton | `v-model:selected` toggle (`aria-pressed`, round ↔ square morph), `width: 'narrow' \| 'default' \| 'wide'` for icon buttons |
| WSlider (+ WRangeSlider CSS) | `size` xs–xl (track 16/24/40/56/96), `centered` (fills from the midpoint), `orientation="vertical"` (length from `--wk-slider-length`) |
| WTabs | `TabItem.icon` (trusted SVG), `iconLayout: 'stacked' \| 'inline'`. The label is wrapped only when the tab has an icon |
| WList | `variant: 'standard' \| 'segmented'` (gapped, individually rounded items) |
| WAppBar | `subtitle` prop/slot on every variant; `titleLines: 1 \| 2` on medium/large; the collapse range includes the extra height |
| WTooltip | `variant="rich"`, `title`, `actions({ close })` slot. With actions it is a persistent non-modal `role="dialog"` with keyboard entry and exit |

### Considered and not built

- **Segmented buttons:** M3 Expressive deprecates them; `WButtonGroup variant="connected"` with toggle
  buttons covers the pattern.
- **Standard/vibrant colour configuration** is implemented where M3 specifies it (WToolbar). FABs already
  offer primary/secondary/tertiary/surface colours.
- **Slider stops/marks beyond ticks** and **variable-height virtual lists** remain on the roadmap.

## 4. Quality bar applied to each item

- Unit tests per component, plus `model-echo` rows for every v-model (WButton toggle, WSideSheet,
  WScrollField, WDateRangePicker).
- Stories for every variant; screenshots checked in headless Chrome, including RTL and touch where relevant.
- The automatic story audit (axe, ID references, leaks, SSR and hydration) and the DOM-less SSR tests.
- Forced colours: elevated or background-only surfaces get borders (modal side-sheet panel, segmented list
  items, contained loading indicator, carousel items, scroll-field wheel, rich tooltip).
- Reduced motion: the loading indicator holds a still, pulsing shape. Carousel and scroll-field snapping is
  instant, the app bar keeps only colour/elevation transitions, and the side sheet does not slide.
- Gates: `state-styles` (`:active` never applies to a disabled control; pinch-zoom never blocked) and
  `tokens-usage`. Before the commit these caught a carousel `:active` rule, a `touch-action: none` on the
  scroll-field wheel and an undefined `--wk-slider-length`.

## 5. Lesson

A variant added only to Vue must not change Vue's **default** DOM. The parity suite compares default
renders with React, so the size class for the default `xs` slider and a wrapper span on tabs without
icons both broke it. Add the class or wrapper only when the variant is active (here `size !== 'xs'` and
`item.icon`).
