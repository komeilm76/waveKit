# Vuetify parity: switch, checkbox, toggle group, snackbars, confirm edit, time input (December 2026)

A batch that read the Vuetify 4.4.0 sources (VSwitch, VSnackbar, VSnackbarQueue, VConfirmEdit,
VTimeInput, VBtnToggle) and brought the matching WaveKit pieces up to them, keeping WaveKit's own
M3 geometry, motion, RTL and accessibility rules. Vuetify was used as a feature checklist, not
copied: every behaviour below is re-derived and tested against the WaveKit components.

## 1. WSwitch: `shape="square"` and `indeterminate`

- **Square** (Vuetify `inset="square"`): the track and thumb get rounded-square corners. The radii
  scale with the track (md: 6 px track, 4 px thumb). It works with every size, `outset` and
  `vertical`.
- **Indeterminate** (`v-model:indeterminate`): the thumb rests mid-track with a dash icon and no
  shadow. The next toggle picks a side and emits `update:indeterminate(false)`. A drag starts
  from the middle (`travel / 2`).
- **ARIA has no mixed switch.** `role="switch"` only allows `aria-checked` true/false. While mixed,
  the control is announced as `role="checkbox"` with `aria-checked="mixed"`, and goes back to
  `role="switch"` once a side is picked. Vuetify gets the same result by setting
  `input.indeterminate` on its native checkbox. This reverses the earlier "no indeterminate, on
  purpose" decision: a summary switch ("all channels") is a real pattern, and the role swap keeps
  it honest.

## 2. WCheckbox: centring and the indeterminate model

- **The bug:** the box is 18×18 `border-box` with a 2 px border, so its content box is 14×14. The
  check svg was positioned in the content box and sat 2 px right and 2 px low; the check path
  itself was 0.19 px low.
- **The fix:** the box is `position: relative`, the svg is `position: absolute; inset: -2px`
  (18×18, i.e. over the border box), and the path is re-centred to `M5 12.25l4.5 4.5L19 7.25`
  in both adapters. The svg offset is confirmed in headless Chrome (0/0, LTR and RTL) and by a CSS
  test.
- **`indeterminate` is a model:** a user change emits `update:indeterminate(false)`. If the parent
  listens and keeps it `true` (a "select all" whose children still disagree), a `nextTick`
  restores the native `input.indeterminate`, because the browser clears it on every click. A plain
  `:indeterminate` with no listener follows its next change instead.
- jsdom only toggles `checked` / `indeterminate` on an **attached** checkbox: mount with
  `attachTo: document.body`.

## 3. Toggle groups from your own buttons (VBtnToggle)

- **How it works:** WButtons with a `value` inside a selectable WButtonGroup (`select="single" |
  "multiple"`) register through provide/inject (`WButtonGroup/context.ts`) and become toggle
  buttons: `aria-pressed`, and each variant's M3 toggle colours.
- **The group owns `v-model`:** a value, or an array in **document order** (sorted with
  `compareDocumentPosition`, not by registration order, so a button inserted at the front comes
  first).
- **Rules:**
  - `mandatory` blocks deselecting the last selection.
  - `mandatory="force"` also selects the first enabled button whenever nothing is selected
    (including after an outside reset).
  - `max` caps a multiple selection.
  - The group's `disabled` makes every button inert.
  - Hidden inputs (`name`) submit the selection.
- **Outside a group,** `value` is the native button value (submit buttons).
- **Not added:** a roving tabindex. The group never had one, and toggle buttons in a plain group
  are tab stops in the APG examples. It stays on the "Vue gaps" list with WChipGroup and WStepper.

## 4. Snackbars

### Core queue (`createToastQueue`)

- **`maxVisible`:** several messages on screen at once. Their clocks run independently. A pause
  holds every visible clock, so the stack never shifts under the pointer.
- **`mode`:** `queue` waits for a free slot; `instant` replaces the oldest visible message with
  end reason `replaced`.
- **`owner`:** a toast rendered by its own component (WSnackbar). Hosts skip it (`include`
  defaults to `!t.owner`), and it is never de-duplicated against identical text.
- **End reasons** (`ToastDismissReason`): `timeout`, `action`, `close`, `swipe`, `replaced`,
  `programmatic`, `cleared`, `dropped`.

### `WSnackbarHost`

- **Layout:** a flex column with a gap (`--_gap`), the newest message nearest the edge
  (`column-reverse` at the top).
- **Leaving:** the leaving element is pinned with `position: absolute` while the others glide by
  FLIP, using `--wk-spring-default-spatial`, with a reduced-motion path.
- **Announcements:** while stacked, the live regions are `aria-atomic="false"`, so each new
  message is announced alone.
- **Holds:** hover, focus and drag holds are released when their message goes away (the removed
  element never fires `pointerleave` or `focusout`).
- **Writing direction:** the host is teleported to `<body>`, so it reads the direction of the place
  it is declared in from the Teleport's anchor comment (`instance.subTree.el.parentElement`). It
  reads it on mount and whenever a message appears, then binds `dir`. Without this, an RTL section
  (or Storybook's RTL toolbar, which sets `dir` on a wrapper and not on `<html>`) got LTR
  snackbars.

### `WSnackbarQueue` and `WSnackbar`

- **`WSnackbarQueue`** (VSnackbarQueue): a `v-model` inbox. Up to `totalVisible` (default 3) show
  at once, `gap` px apart. The rest wait; nothing is ever replaced. `:total-visible="1"` gives the
  classic M3 one-at-a-time behaviour.
- **`WSnackbar`** (VSnackbar): a single snackbar opened with `v-model`, needing no host or
  composable. It renders its own host and takes turns in the app's queue as an `owner` toast, so
  it never overlaps `useSnackbar()` messages.
  - `mode="instant"` (default) replaces what is on screen; `mode="queue"` waits.
  - Setting the model to `false` closes it, or takes it out of the line, **without** a `dismiss`
    event. Closing by itself sets the model back to `false` and emits `dismiss(reason)`.

## 5. WConfirmEdit (VConfirmEdit)

- **The draft:** the default slot edits a deep copy (`utils/clone.ts`: plain objects, arrays,
  Dates, Maps and Sets; functions are kept by reference). OK writes the draft to the model and
  emits `save`; Cancel re-copies the model and emits `cancel`. A new value from outside replaces
  the draft.
- **Disabled actions:** while pristine the actions are disabled. `disabled` overrides this:
  `true`, `false`, `['save']` or `['cancel']`.
- **Slot props:** `model` (a ref), `save`, `cancel`, `isPristine`, `actions` (a VNode). Render
  `actions` yourself to place them; otherwise they follow the content. `hideActions` drops them.
- **Gotcha:** `deepEqual` must read through Vue's proxies, not `toRaw`. A `toRaw`-ed comparison
  inside a computed tracks nothing, so `isPristine` never updated after nested edits. The tests
  caught it.
- The component renders no wrapper; only `.wk-confirm-edit__actions` is styled.

## 6. WTimeInput (VTimeInput, without the picker menu)

### The masking engine (`@wavekit/core` `date/time-mask.ts`)

- **What it does:** masks typed text into `HH:mm[:ss][ period]`:
  - separators appear as you type;
  - a first digit that cannot start a segment is padded (`9` → `09:`);
  - overflow digits are dropped;
  - `a` / `p` (and the locale's localised first letters) set the period;
  - Persian and Arabic digits are read.
- **Other helpers:** `stepWallTime` and `segmentAt` / `segmentRange` drive the arrow keys.
- No `findLast`: core's lib target is below ES2023.

### The component

- **Model and commit:** the model is `HH:mm` / `HH:mm:ss` (24-hour) or `null`. A value is applied
  on blur and Enter (`updateOn`); an hour on its own means `:00`.
  - A half-typed time keeps the old value and shows "Enter a time like 21:30".
  - An out-of-range time shows "Choose a time between …".
  - Empty text clears the value to `null`.
  - With `updateOn: []`, leaving the field puts the value back.
- **12-hour:** without a typed period, the time keeps the half of the day the current value has.
- **Arrow keys:** ↑ / ↓ step the segment under the caret (minutes by `step`, snapping), clamp to
  `min` / `max`, and leave that segment selected. On the period, they flip it.
- **Backspace / Delete next to a separator** remove the nearest digit. Otherwise the mask puts the
  separator straight back and the key seems dead. The separators stay while digits follow
  (`09:|30` → `00:30`); at the end they go too, so deleting backwards empties the field
  (`09:` → `0`).
- **Input attributes:** the field is always `dir="ltr"` (digits read left to right) and
  right-aligned in RTL. `inputmode="numeric"` is used in 24-hour mode; a hidden input is rendered
  for `name`.
- **Passing attributes through:** `dir`, `onInput` and the like are not WTextField props. Passing
  them directly fails vue-tsc (TS2353), so they go through `mergeProps(attrs, …)` in `v-bind`.
  This also keeps the caller's listeners.
- **Verified in headless Chrome with real keystrokes, LTR and RTL:** `745p` + Enter → `19:45`; ↑↑
  in the minutes → `19:47` with `[3-5]` selected; Backspace to empty; `3` + Tab → `15:00`.
- **Not built:** the picker menu (use WTimePicker) and the grey "remaining format" hint.

## 7. Testing notes

- **Mutation checks:** each new test file was checked by breaking the code on purpose:
  - dropping the owner filter;
  - forcing `aria-atomic`;
  - removing the hold release;
  - turning the document-order sort into a no-op.

  The order test first passed against the broken sort, because registration order happened to
  equal document order. It now prepends a button.
- **Headless Chrome with puppeteer:** triple-click does not reliably select all of an input's text.
  Use `el.select()` before typing.
- A story's `<code>` with unbreakable JSON set the grid track's minimum width and pushed a card
  out of its 400 px column. Use `overflow-wrap: anywhere` on such readouts.
