# Roving focus groups and the time-input picker (December 2026)

Two items from the ROADMAP's "Vue gaps still open" list, plus the fixes they exposed. Each change
has a test that fails without it. Behaviour was checked in headless Chrome (LTR, RTL, 360 px).

## 1. One tab stop per group (roving tabindex)

### Before
WButtonGroup, WChipGroup, WStepper and WSplitButton put every item in the Tab order. A five-chip
filter row cost five Tab presses to cross. Only WToolbar and WGlassToolbar used `useRovingFocus`.

### `useRovingFocus` changes

| Option or rule | Why |
| --- | --- |
| `preferred()` | While focus is outside the items, the tab stop goes to this item: the pressed toggle, the selected chip, the header nearest the current step. This is the radio-group convention: Tab lands on the choice. |
| `enabled` | A reactive switch. `false` removes the tabindex the composable set, so every item becomes a tab stop again. This is how `roving` props are implemented. |
| Hidden inputs are skipped | WButtonGroup renders `<input type="hidden">` for forms, and the default item selector matched it. |
| Keys only on items | Only keys pressed on a candidate item are handled. Content elsewhere in the container (a WStepper panel, a vertical stepper body) keeps its own arrows. |
| "Outside" means "not on an item" | The first version meant "outside the container". That broke WStepper vertical, whose bodies sit inside the root. |
| `focusout` restores `preferred` | Tabbing away and back lands on the selection again, not on the last visited item. |
| The MutationObserver watches `aria-pressed`, `aria-checked`, `aria-selected`, `aria-current`, `disabled` and `aria-disabled` | Selecting another toggle moves the stop. A focused item that becomes disabled hands the stop on. |

### Per component

| Component | Items | Tab stop | Opt out |
| --- | --- | --- | --- |
| WButtonGroup | its buttons | the first pressed enabled button, else the first | `roving` defaults to on for `select="single"` / `"multiple"` and off for `"none"`. An action row stays plain Tab order unless `roving` is set. |
| WChipGroup | `.wk-chip__action` (the remove button stays at `tabindex="-1"`; Backspace / Delete remove) | the first selected chip | `:roving="false"` |
| WStepper | the header buttons only (vertical bodies excluded) | the clickable header nearest `current`, looking at earlier steps first | none. Non-clickable headers are `div`s and never stops, so at step 1 of a linear stepper Tab goes straight to the panel. |
| WSplitButton | both halves | both halves stay in the Tab order (they are two different actions). ← / → move between them without wrapping; ↓ on the menu half still opens the menu. | none |

WNavigationBar and WNavigationRail are lists of links and keep plain Tab order, like other
navigation landmarks.

### Input chips: focus after removal
Removing a focused input chip used to drop focus to `<body>`. Now Backspace moves focus to the
previous chip (as when deleting text), and Delete or the remove button move it to the next one.
Each falls back to the other side when there is no chip on the preferred side. Rules:

- Chips still leaving through a `<TransitionGroup>` (`*-leave-active`) and disabled chips are
  skipped.
- Focus moves only if it was in the removed chip and is now on `<body>` or still in the leaving
  chip. A parent that moved focus on purpose (a combobox back to its text field) wins.
- Nothing moves if the parent keeps the chip.

### WPopover: focus restore during the leave transition
`restoreFocus` asked whether focus was still inside `surface.value`. In a browser, the leaving
surface stays in the document (still holding focus) after the ref is cleared, so focus looked as
if it had moved on purpose, and Escape left it on the leaving surface. Fix: capture the surface
element before closing and test against that.

## 2. WTimeInput: picker and format hint

### Shared panel
`WTimePicker`'s panel (segments, dial, AM/PM, range message, Cancel/OK, `layout` fitting) moved
into an internal **`WTimePanel.vue`**. WTimePicker and WTimeInput both render it.

- `v-model` is the draft. The panel keeps a synchronous local copy (`shallowRef` behind a
  writable computed). A controlled `defineModel` only reads the new value back after the parent
  re-renders, so two keys handled in one task would both step from the old value. The
  `api-review` test with two back-to-back ArrowUps caught this during the extraction.
- `confirm(v)` emits the draft snapped to `step`. OK is disabled while `allowed(v)` is false.
- The contracts guard (`test/contracts.test.ts`) needs internal components in its registry
  (`WClockDial`, now `WTimePanel`).

### Picker (`picker`, opt-in)
- A trailing clock button (`aria-haspopup="dialog"`, `aria-expanded`) and **Alt+↓** open the
  panel. It appears in a popover, or in a bottom sheet on compact windows (`sheet`: `auto` |
  `always` | `never`).
- On open, any pending typed text is committed first. The panel then starts at the value, or at
  "now" snapped to `step`, clamped into `min` / `max`, so OK is usable at once.
- OK applies hours and minutes and **keeps the value's seconds** (the panel has no seconds
  segment). Cancel and Esc change nothing. Focus returns to the input.
- Readonly or disabled: the button is disabled and Alt+↓ does nothing.
- **Difference from Vuetify's VTimeInput:** VTimeInput hides the actions, and its picker's
  `mousedown` handler prevents default so focus stays in the text field. WaveKit's panel takes
  focus (the hour segment) and has explicit Cancel/OK, the same as WTimePicker, so the keyboard
  and screen-reader flow is the same in both components.

### Format hint (`formatHint`, on by default)
While focused (not readonly or disabled) and non-empty, a grey overlay shows the rest of the
shape after the typed text: `09:3` → `09:3` + `- AM`. Core `timeMaskHint(text, opts, period)`
returns the remainder (`'0'` → `-:--`, `'09:'` → `--`, 12-hour adds ` --` or the known period,
complete text → `''`).

- The overlay is `aria-hidden`. It holds an invisible copy of the typed text followed by the
  hint, in the input's own font longhands (Chrome reads the `font` shorthand back as empty),
  letter spacing and padding.
- **RTL.** The input is `dir="ltr"` and end-aligned, so its text hugs the right edge and the hint
  would land on top of the digits. The component reserves the hint's width as extra right
  padding *plus an equal negative left margin*. The text moves left to make room, and the
  input's outer size (and the field's) never changes. Measured in Chrome: the field stays at
  334–566 px in both directions.
- A `ResizeObserver` on the wrapper, active only while the hint shows, places it again on
  rotation, window resize or a web font arriving. Reserving room cannot resize the wrapper, so
  this cannot loop.
- **Probe lesson:** canvas `measureText` ignored the input's rendering details and suggested a
  13 px offset that did not exist. Screenshots at 4× decided it.

## 3. WDialog keeps the direction of where it is declared
The time-input sheet rendered LTR on an RTL page. WDialog copied `getDirection(document.activeElement)`
on open, which fails in two common cases:

- Safari does not focus a clicked button, so `activeElement` is `<body>`. A programmatic
  `.click()` behaves the same way.
- Alt+↓ opens the sheet from the `dir="ltr"` input itself.

WDialog's root is a fragment (activator slot + Teleport), and the fragment's start anchor stays
in the declaring container. The dialog now reads the direction there
(`instance.subTree.el.parentElement`). It falls back to the focused element only before mount.
This also fixes the WDatePicker and WTimePicker sheets, and any app dialog opened while focus is
on an LTR field.
