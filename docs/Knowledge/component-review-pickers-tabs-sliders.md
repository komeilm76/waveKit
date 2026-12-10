# Component review: pickers, tabs and sliders (December 2026)

A batch driven by reported faults (time picker, confirm edit, horizontal timeline) and missing
variants (vertical tabs, tab sizes, slider variants), plus a general review. Each change has a test
that fails without it; geometry was measured in headless Chrome (LTR, RTL, 360 px).

## 1. WTimePicker

### Typed input
The segments used `@change` with `:value="pad(hour)"`. Two consequences:

- **Enter lost the typed value.** Enter fires *before* `change`, so `11` + Enter confirmed the old
  9:30.
- **A second digit was blocked.** The re-rendered `"01"` filled `maxlength="2"`.

Now each segment keeps its typed text in an `editing` state and applies it on `input`:

| Behaviour | Rule |
| --- | --- |
| Live apply | A valid number is applied as you type; the field shows what you typed, not the padded value. |
| Auto-advance | The hour moves to the minutes after 2 digits, or after one when no two-digit hour can start with it (`n × 10 > highest`: `7` in 12-hour, `3` in 24-hour). |
| Focus | Selects the segment, so typing replaces it. |
| Blur | An incomplete or invalid entry (`0` in 12-hour) reverts. |
| Digits | Full-width and Persian/Arabic digits go through `toAsciiDigits`; input during an IME composition (`isComposing`) waits for the commit. |
| Step | Minute arrows move along the `step` grid (09:07 ± 15 → 09:15 / 09:00); a typed minute snaps to the step on OK. |

### Layout
The portrait panel is 326 × 450 px, and a popover is at most about 388 px tall on an 800 px
screen. So OK sat below the fold, inside a scrolling popover. Changes:

- **`layout`** (`auto` | `portrait` | `landscape`). `auto` measures two frames after opening. It
  switches to the landscape grid (548 × 360) when the popover would scroll and the viewport is at
  least 600 px wide.
- **Actions.** The popover's action row is sticky, so OK is reachable even when it scrolls.
- **Width.** A `:has(.wk-time-panel--landscape)` rule lifts the popover's 360 px width cap.
- **Phone sheet.** It overflowed a 360 px screen: the dialog's implicit grid column was sized to
  its content. `.wk-dialog` now uses `grid-template-columns: minmax(0, 1fr)`.
- **24-hour dial.** The inner ring moved to `R − 70`, so the selected outer knob no longer
  overlaps the inner numbers.

Still open: in 12-hour mode the hour arrows wrap across noon and midnight and are not clamped to
`min`/`max`. Instead, OK is disabled and the range message shows.

## 2. Popover placement in RTL
`computePosition` treats `start`/`end` as physical x. In RTL, a `bottom-start` time-picker popover
therefore hung off the anchor's left edge, toward the inside of the page.

`useFloating` now calls `logicalPlacement(placement, rtl)` first. In RTL it swaps `-start` and
`-end` for top and bottom placements. Sides (`left-start` for WMenu submenus) stay physical,
because their callers already choose a side per direction. Measured in Chrome after the change:

- the RTL time-picker popover's right edge matches the field's right edge (646 / 646);
- WMenu in RTL also lines up on the right.

## 3. WConfirmEdit: one actions row
The slot exposes `actions` as a getter: reading it means "I place the actions myself", so the
fallback row is skipped. That works only if the getter is read while WConfirmEdit renders. It is
not read in time when:

- `actions` goes into another component's slot (a WCard footer), which renders later;
- a template uses `v-slot="edit"` and reads `edit.actions`, rather than destructuring.

In those cases both rows appeared. `actions` is now a VNode of a small component that counts
itself on mount and unmount. The fallback renders only when the getter was not read **and**
nothing is mounted. If the slot stops rendering its actions, the fallback comes back.

## 4. WTabs
- **`orientation="vertical"`:** a column of tabs with the indicator on the inline-end edge,
  following Vuetify's vertical tabs. ↑/↓ move between tabs.
- **`size`:** `sm`, `md` or `lg`, at 32 / 40 / 48 px (stacked icon + label: 48 / 56 / 64). Before
  this, tabs were always 48 px.
- **Indicator:** it is measured after mount, which made it slide in from 0. A `data-settling`
  attribute suppresses the transition for two frames.
- **`data-moving`:** now `forward` / `backward` in Vue and React (the React adapter shares
  `tabs.css`).

## 5. Sliders
- **`marks`** (`WSlider`, `WRangeSlider`): `(number | { value, label? })[]`, normalised by
  `marks.ts` (in range, sorted, de-duplicated).
  - Stop dots are active up to the value (between the thumbs for a range, or from the centre when
    centred).
  - Labels sit under the track, or beside it when vertical (`--wk-slider-mark-space`, 48 px).
  - A labelled mark becomes the thumb's `aria-valuetext` unless `format` is set.
- **Pressing a label** jumps to exactly that mark and focuses the thumb.
  - The label strip has `pointer-events: none`, so the gaps between labels are not targets; the
    labels themselves take presses.
  - The press stops propagating, so the track's press-to-position does not also run.
  - WRangeSlider moves the closer thumb; outside the range that is always the nearer end.
- **Inset `icon`** (WSlider, sizes md–xl, not centred): it moves outside the active part once that
  part is too short to hold it.
- **WRangeSlider `orientation="vertical"`:** the bottom is `min`; the arrow keys are not mirrored
  in RTL.

## 6. WTimeline horizontal
- **Alignment.** Items were independent flex columns, so a long title pushed its dot down. The
  horizontal layout is now a grid whose items use `subgrid` rows (opposite / dot + line / content),
  so every dot sits on one line.
- **Halos.** The scrolling row clipped the dot halos; it uses padding 8 / margin −8.
- **Active step.** It is revealed with `scrollBy` on the row itself. `scrollIntoView` would also
  scroll the page.
- **Host.** It no longer sets `container-type`. In shrink-to-fit parents a size container
  collapsed to zero width.
- **Alternate.** Vertical `alternate` keeps the time visible when it falls back to `start` in
  containers under 560 px.

## 7. Smaller findings
- **WScrollField:** keys during an IME composition no longer commit or revert the typed draft.
- **Escape guards elsewhere:** WSelect's trigger and WCombobox's chips handle keys on
  non-editable elements, where no composition can happen, so they need no guard.
- **Theme editor:** `contain-intrinsic-inline-size: 320px` stops it collapsing in shrink-to-fit
  containers. The same `container-type` pitfall as the timeline.
