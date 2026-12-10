# Component review: focus, typed input and input methods (December 2026)

A deep review of the Vue components, driven by a behaviour sweep over every story (Enter on each
control, Escape on each overlay, console errors, RTL overflow, duplicate ids; LTR and RTL) and by
reading the sources. Each finding below has a test that fails without the fix. React received the
same fixes where it has the component (WDialog, WTooltip, WTextField).

## 1. Focus must never fall to `<body>`

When the focused element disappears or becomes disabled, the browser moves focus to `<body>`. A
keyboard or screen-reader user then starts again from the top of the page. The sweep found that
in several places:

| Where | Cause | Fix |
| --- | --- | --- |
| WTimePicker, WDatePicker, WDateRangePicker | WPopover gave focus back to its `anchor`, which for the pickers is a non-focusable wrapper | WPopover remembers what had focus at open and falls back to it; focus that a `close` listener already placed (WDatePicker → its input) is left alone |
| WCalendar | Picking a day of the adjacent month swaps the grid (Transition); `focusActive` also matched the leaving grid | Query `:not([class*="leave-"])`; keep focus when the pick came from inside the calendar |
| WNumberInput − / + | A keyboard press that reaches the limit disables the focused button | After a keyboard activation (`detail === 0`) that disabled the button, focus goes to the input |
| WAlert close / actions | The alert unmounts | `rescueFocus(container, prefer?)` on close |
| Standard WSideSheet | Hides in place (`visibility: hidden`) | `rescueFocus` to the opener |
| WExpansionPanel | Content collapses (Cancel inside, another panel opening) | `rescueFocus` to its own header |

`rescueFocus` (`packages/vue/src/utils/focus.ts`) does nothing unless the container holds the focus.
It tries `prefer`, then the next tabbable element after the container, then the one before it.
Each candidate must be connected, visible (`checkVisibility`, falling back to computed styles in
jsdom) and must actually take focus.

Call it **before** the element leaves: from a `watch` with the default `pre` flush, or right before
setting the model.

Sweep false positives worth knowing: disabled controls (they cannot take focus), and a button
inside a panel that is still leaving (`mode="out-in"`). In real use focus has already moved, and a
double Enter on stepper Continue advances exactly one step.

## 2. Leaving surfaces take no clicks

During a leave transition the old DOM is still hit-testable. A second click on a closing dialog's
"Discard" ran the handler again; `@click="remove(); close()"` removed twice. One rule in the
utilities layer of `interaction.css` fixes every component at once:
`[class*='wk-'][class*='-leave-active'] { pointer-events: none !important }`. It has to sit in the
utilities layer because the snackbar host and tooltip set `pointer-events: auto` in the components
layer. Verified in Chrome: the second click no longer reaches the button.

## 3. Typed numbers in every script

- **Digits:** `toAsciiDigits` (core `utils/text.ts`) maps Arabic-Indic, Persian **and full-width**
  (０–９, typed by CJK input methods) digits.
- **Number text:** `parseNumberText` reads number text the way people type it:
  - grouping in either convention;
  - a lone `,`/`.` followed by three digits is grouping only in whole-number fields;
  - the Arabic `٫` `٬`, full-width `．` `，` `－`, and the Unicode minus are accepted;
  - text that is not one number gives `null`. It is never "the first digits".
- **WNumberInput:** invalid text puts the old value back instead of clearing it. Home/End without a
  bound keep their caret meaning. A held repeat stops at the limit. The prefix/suffix is spoken via
  `aria-valuetext`.
- **WOtpInput:** native digits count, and there is no `maxlength`, which used to truncate a spaced
  paste before cleaning.

## 4. Input method editors (IME)

While a Chinese/Japanese/Korean input method composes, Enter **confirms the text** and Esc
**cancels the composition**. Both arrive as keydown events with `isComposing: true`. Handlers must
ignore them:

| Component | Without the guard |
| --- | --- |
| WCombobox | Enter picked the highlighted option |
| WSearch | Enter submitted half a query |
| WNumberInput, WTimeInput | Enter committed early |
| `onDismiss` (all popovers and menus), WDialog, WSideSheet, WNavigationDrawer | Esc closed the surface, and a dialog form was lost |

Filtering inputs (WNumberInput, WOtpInput) must not rewrite `input.value` during composition, or
the IME breaks mid-word. They skip `input` events with `isComposing` and run once more on
`compositionend`. In Chrome, CDP `Input.imeSetComposition` opens a real composition: the following
Esc/Enter keydowns report `isComposing: true`, and the combobox stays open with nothing picked.

## 5. Escape closes only the top-most layer

A tooltip on a focused button inside a dialog listened on `document` (bubble phase).
`stopPropagation()` does not stop other listeners on the same node, so one Esc hid the tooltip
**and** closed the dialog. Tooltips (component, directive, React) now listen on `window` in the
capture phase, the first stop on the event path. The first Esc dismisses the tooltip; the next one
closes the dialog or menu.

## 6. Smaller fixes

- **WTextField label:**
  - Date, time, datetime-local, month, week, color and file inputs always show their own mask, so
    the label stays floated (new "Native date and time" story).
  - Browser autofill floats it too (`:has(:autofill)`).
  - A click on a control in a slot, such as a picker toggle, keeps its own click instead of
    focusing the input.
- **WSelect / WCombobox:** picking the already selected option emits nothing, like a native select.
- **WSelect:** the phone sheet renders the same `option` slot as the popover, and `labels.done`
  localises its Done button.
- **WFabMenu "Colours" story:** the closed list is wider than the FAB and is end-aligned. Its
  start padding now leaves room for it, so there is no horizontal scroll at 360 px in either
  direction. In real use, the end corner always has that room.

Checked and found sound: WRating, WSlider, WMenu (Space opens without the keyup toggling it
shut), the WDialog Escape focus return, the WSelect sheet focus, and RTL `dir` capture on every
teleported surface.
