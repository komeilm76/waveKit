# Variants and sizes: buttons, chips, fields and cards (December 2026)

A completeness pass over the four most-used surfaces, measured against Vuetify 4.4 (VBtn, VChip,
VTextField, VCard) and the M3 Expressive token files (androidx `compose/material3/tokens`). Every
change has a test in `packages/vue/test/components/VariantsAndSizes.test.ts` that fails without it
(seven mutation checks). Geometry was measured in headless Chrome in LTR, RTL, at 360 px and in dark mode.

**Parity rule:** these are Vue-only additions. Default props render the same DOM as before, and
modifier classes appear only for non-default values. As a result, the React parity contracts still pass unchanged.

## 1. Buttons: full width, router links (sizes unchanged)

The button sizes (xs–xl, 28/32/40/48/56 px) stay as they are. We decided not to adopt the M3
Expressive heights and not to add new size steps.

| Prop | Values | Behaviour |
| --- | --- | --- |
| `block` (WButton, WButtonGroup, WSplitButton) | `true`, `'compact'` | `true`: fills the container. `'compact'`: fills it only in compact windows (`max-width: 599.98px`, M3's compact class). Side by side on a desktop, full-width thumb targets on a phone. In groups the buttons share the width equally. In a split button the main action grows and the menu toggle keeps its size. |
| `to` (WButton) | a route location | NuxtLink / RouterLink when registered, else `<a href>` (string `to`). Shares `utils/router-link.ts` with the navigation items. While disabled, no router link is rendered. |

**The "block does nothing" report (133 px instead of 181 px)** was a story bug, not a component bug.
Storybook's centred canvas shrink-wraps its child, so `inline-size: 100%` resolved to the button's
own width. The Playground now renders inside a fixed-width frame. The `FullWidth` story shows a
sign-in stack, compact-only dialog actions, a connected group and a split button.

**Lesson:** to check a fill-the-container option, measure it against a parent that has its own width.
A shrink-to-fit parent makes `100%` circular.

## 2. Chips: sizes, colours, router links

| Size | Height | Padding (text / icon side) | Icon | Avatar | Type | Corner |
| --- | --- | --- | --- | --- | --- | --- |
| xs | 24 | 8 / 4 | 14 | 18 | label-sm | sm |
| sm | 28 | 12 / 6 | 16 | 20 | label-md | sm |
| md | 32 | 16 / 8 | 18 | 24 | label-lg | (M3 default) |
| lg | 40 | 16 / 10 | 20 | 28 | title-md | md |
| xl | 48 | 20 / 12 | 24 | 36 | title-md | md |

- The touch target `::after` uses the inset `min(0px, (h − 48px) / 2)`, so every size still gives a 48 px target.
- `WChipGroup size` sets the size for every chip in the group (provided through context), and WCombobox passes its field `size` on to its chips.
- `color`: primary, secondary, tertiary, error, success or warning, through three variables (`--_c`, `--_container`, `--_on-container`):
  - assist and suggestion chips get a 12 % tint;
  - elevated chips keep the surface and take the colour for their text;
  - an unselected filter chip is transparent, with a 45 % colour border;
  - a selected chip uses the container colour.
- An unselected coloured filter chip stays outlined in its colour. The first version tinted it, and then selected and unselected chips looked alike (caught in Chrome).
- **Bug fixed:** a filter chip with its own leading icon lost that icon while unselected. The slot was collapsed to 0 for every filter chip. Only a filter chip *without* its own icon collapses now (`:not(.wk-chip--has-leading)`), and one with an icon keeps it. A first attempt used `:empty`, but it was fragile, because whitespace text nodes defeat it.
- An avatar sits as far from the edge as from the top and bottom (`(h − avatar) / 2`, 4 px at md, as in M3), at every size.
- `to` works as on WButton.

## 3. Fields: five sizes, `underlined`, `loading`

These apply to WTextField, WSelect, WCombobox, WNumberInput, WDatePicker, WDateRangePicker
(both fields), WTimeInput and WTimePicker. The shared types `FieldSize` and `FieldVariant` live in `utils/field.ts`.

`field.css` takes its geometry from seven variables on `.wk-field`. The size modifiers only change these variables:

| Size | `--_h` | `--_px` (text edge) | `--_px-icon` | `--_icon` | `--_action` | `--_row-pt` | `--_float-y` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| xs | 40 | 12 | 8 | 20 | 32 | 12 | −18px |
| sm | 48 | 12 | 10 | 20 | 36 | 14 | −19px |
| md | 56 | 16 | 12 | 24 | 40 | 16 | −118 % |
| lg | 64 | 16 | 12 | 24 | 40 | 18 | −20px |
| xl | 72 | 20 | 16 | 24 | 48 | 20 | −21px |

- The input font stays at `max(16px, body-lg)` at every size, because iOS zooms into smaller inputs.
  Only xs tightens the input's line height, to 20 px.
- The clear and reveal buttons, the date/time picker toggle and the number-input steppers all take `--_action` / `--_icon`.
  The steppers are `min(48px, --_h)`.
  Each is centred on the icon slot with the margin `(icon − action) / 2`, and keeps a 48 px touch target.
  The picker toggle was a fixed 40 px with `margin: -8px` before. At xs it stuck out of the 40 px field.
- The multi-select WCombobox pins its label at `--_h / 2` (it was a literal 28 px). Its filled row reserves `--_row-pt + 10px`.
- **Underlined** reuses the filled bottom line and floating label, but has no container fill and
  `--_px: 0`: the text, icons and support text sit on the line's edges. Trailing action buttons
  therefore overhang the end by `(action − icon) / 2` (8 px at md). Only their round state layer
  overhangs, while the icon lines up with the line's end. This is the same choice Vuetify makes.
  At 360 px it causes no overflow.
- **`loading`** (WTextField): a 20 px spinner before the clear button, plus `aria-busy` on the input or textarea.
- **Bug fixed (found in Chrome):** with a leading icon, the outlined label floated into the notch from the wrong x.
  At sizes other than md, `--_label-x` assumed md's paddings. It is now
  `calc(var(--_px) - var(--_px-icon) - var(--_icon) - 16px)`, mirrored in RTL. Re-measured at every size, in both directions.

## 4. Cards: header, horizontal, loading, router links

| Prop / slot | Behaviour |
| --- | --- |
| `title`, `subtitle`, `headingLevel` (default 3) | The M3 card header: a real `<hN>` title (title-md) and a supporting line (body-md). The `header` slot still replaces the whole header. |
| `#leading`, `#trailing` | Avatar or icon before the headings, a control (overflow menu) after them. A trailing control counts as a nested action, like `#actions`. On a clickable card the primary action then becomes the stretched overlay, labelled by the title. Clicks on the trailing control do not activate the card. |
| `orientation="horizontal"` | A grid with the media in the first column, as wide as `--wk-card-media-size` (default 40 %) and mirrored in RTL. Header, body and actions stack beside it. The media fills the card height, and `mediaRatio` sets its minimum height. |
| `loading`, `loadingLabel` | An indeterminate WProgress bar along the top edge, above the media, plus `aria-busy` on the card. |
| `to` | Like WButton: the root (or the overlay, when the card has nested actions) is the router link. A string `to` without a router becomes `<a href>`. |

- **Bug fixed:** an actions row directly under the media (no header or body) had no top padding.
  The same was true of an actions row directly under the header.
- **Bug fixed:** a card with only a header (a title-only link card) had no bottom padding.
  The fix uses `:has()`: `.wk-card__header:not(:has(~ :is(.wk-card__body, .wk-card__actions)))`.
- The WCard corner stays 16 px, while M3 uses 12 px. Changing it would visibly restyle every existing card for no functional gain.
- `progress.css` is now imported before `card.css`. The `styles-structure` guard enforces dependency order.

## 5. Guards updated (same intent, new form)

`test/state-styles.test.ts` pinned the old literals. Each assertion now checks the variable *and* its md value:
- `padding-inline-end: var(--_px-icon)` with `--_px-icon: 12px`;
- the `:is(.wk-field--filled, .wk-field--underlined)` line rules;
- the combobox label at `calc(var(--_h) / 2)`;
- the toggle at `var(--_action, 40px)` with the `min(0px, …)` target inset.

`WTextField.test.ts` checks the autofill float on the shared filled/underlined selector.
