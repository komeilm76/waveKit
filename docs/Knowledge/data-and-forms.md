# Data and forms

_Applies to WaveKit v0.4. Covers dates and times, data tables, pagination, validation and the
timing of error messages, file upload, steppers and skeletons. It explains what we built, why we
chose each behaviour, and which mistakes we made and fixed along the way._

> **Where the code lives**
>
> | Layer | Path | Contents |
> |---|---|---|
> | Core (framework-neutral, no DOM) | `packages/core/src/date/` | `PlainDate`, calendar grid, typed-date parsing, keyboard targets, time and the clock dial maths |
> | | `packages/core/src/data/table.ts` | sorting, filtering, paging, pagination item lists |
> | | `packages/core/src/forms/validation.ts` | rules, async validation, error-timing predicates |
> | | `packages/core/src/files/files.ts` | `accept` matching, size formatting, file validation |
> | Styles | `packages/core/src/styles/components/` | `calendar`, `date-picker`, `time-picker`, `data-table`, `pagination`, `stepper`, `skeleton`, `form`, `file-upload` |
> | Vue | `packages/vue/src/components/` | `WCalendar`, `WDatePicker`, `WTimePicker` (+ `WClockDial`), `WDataTable`, `WPagination`, `WStepper`, `WSkeleton`, `WForm`, `WFileUpload` |
> | | `packages/vue/src/composables/useForm.ts` | `useForm`, `useField`, `provideForm` |
>
> All the logic is in core, so the React and Angular adapters will reuse it unchanged. The
> adapters only add rendering and event wiring.

---

## 1. Dates without time zones

### 1.1 The problem
A JavaScript `Date` is an *instant in time*. A birthday or a hotel check-in is a *calendar day*.
If you store a calendar day as a `Date`, you get bugs like these:

- `new Date('2026-12-06')` is midnight **UTC**. In New York that is the evening of 5 December,
  so the picker can show the wrong day.
- Adding a day with `setDate(d + 1)` can skip or repeat a day when daylight saving time changes.
- Two users in different zones see different dates for the same stored value.

### 1.2 The model
WaveKit uses a plain value object, the same idea as `Temporal.PlainDate`:

```ts
interface PlainDate { year: number; month: number /* 1–12 */; day: number }
```

- Components exchange **ISO strings** (`'2026-12-06'`). This is the same format as
  `<input type="date">`. It sorts correctly as text and survives JSON.
- All arithmetic is plain integer maths. `addMonths` **clamps to the end of the month**
  (31 Jan + 1 month = 28/29 Feb, not 3 March).
- Formatting uses `Intl.DateTimeFormat` with `timeZone: 'UTC'` on a UTC date built from the
  parts, so the user's own time zone can never move the day.
- `today()` is the only function that reads the clock. It uses the local calendar day, because
  that is what the user means by "today".

### 1.3 The calendar grid
- **Always 6 rows × 7 columns**, using days from the previous and next months, which are marked
  `outside`. If the grid had 4, 5 or 6 rows depending on the month, its height would change while
  you page through months and the buttons under the pointer would move.
- **The first day of the week comes from the locale**: Sunday for `en-US`, Monday for `de-DE`,
  Saturday for `fa-IR`. The first choice is `Intl.Locale#getWeekInfo()` (or the older
  `weekInfo` property). If neither exists, a small CLDR region table is used.
- Weekday names use the `narrow` style for the header (S M T W …). The `long` name goes in
  `<abbr title>`, so screen readers and hover users get the full word.

### 1.4 Keyboard (WAI-ARIA date grid)
`calendarKeyTarget(key, focused, shift, { firstDay, rtl, min, max })` returns the next focused
date. It is pure logic, so it is unit-tested in core.

| Key | Moves to |
|---|---|
| ← / → | previous / next day (**swapped in RTL**) |
| ↑ / ↓ | same weekday in the previous / next week |
| Home / End | first / last day of the week (locale-aware) |
| PageUp / PageDown | same day in the previous / next month (clamped to the month end) |
| Shift + PageUp / PageDown | same day in the previous / next year |
| Enter / Space | select |

The result is clamped to `min`/`max`. If focus moves into another month, the view follows and
the grid slides in that direction.

Only **one** day button has `tabindex="0"` (roving tabindex), so Tab leaves the grid in one step.
Every day has a full `aria-label` ("Sunday, December 6, 2026"). Today has `aria-current="date"`.
Disabled days use `aria-disabled` rather than `disabled`, so keyboard users can still move across
them and screen readers still read them.

### 1.5 Touch
- **Swipe** left/right on the grid changes the month. Only **touch and pen** count, not a mouse
  drag. A swipe needs at least 50 px and must be at least 1.5× more horizontal than vertical, so
  vertical page scrolling never changes the month.
- Day targets are 48 px. Month arrows sit in the header, within thumb reach on a sheet.

### 1.6 Range selection
- The first click sets the start. The second click sets the end **in either order**: clicking an
  earlier date swaps the two.
- Before the second click, the range **previews** the day under the pointer, or the keyboard focus.
- `select` is emitted only when the range is complete. `update:modelValue` fires on each click.

---

## 2. Typed date and time input

**Why both typing and a picker?** Studies of form usability, and the GOV.UK design system, show
that typing is much faster for dates the user already knows (date of birth, card expiry).
Scrolling a calendar back 40 years is painful. A calendar is better for dates the user is still
choosing ("a Friday next month"). So `WDatePicker` supports both.

### 2.1 Parsing (`parseDate(text, locale)`)
- The **field order comes from the locale** (`dateFieldOrder` uses `Intl.DateTimeFormat#formatToParts`).
  So `3/4/2026` is 4 March in `en-US` and 3 April in `en-GB`. The placeholder shows the expected
  pattern (`MM/DD/YYYY`, `DD.MM.YYYY`, `YYYY/MM/DD`).
- **ISO** `YYYY-MM-DD` is always accepted, whatever the locale.
- **Persian and Arabic-Indic digits** are normalised (`۱۴۰۵` → `1405`).
- **Two-digit years** use a fixed pivot: `00–49` → 2000–2049, `50–99` → 1950–1999.
- Any separator works: `/ . - space`.
- Impossible dates (31/02) are rejected. They are **not** rolled over into March.

### 2.2 What happens with bad input
Invalid text is **kept** in the field and explained ("Enter a date like DD/MM/YYYY"). It is
never silently cleared. The user can fix one wrong digit instead of retyping everything. A valid
date outside `min`/`max` gets a different message ("This date is not available").

### 2.3 Time (`parseTime`)
Accepts `9`, `930`, `0930`, `9:30`, `9.30`, `9:30pm`, `9 PM`, `21:30`, and `12am`/`12pm`
correctly. The result is snapped to `step` minutes when one is given. Whether the display uses a
12- or 24-hour clock comes from the locale (`uses12Hour` reads `hourCycle`). The `hour12` prop can
override it.

### 2.4 The clock dial (`WClockDial`)
- `pointToAngle(x, y, cx, cy)` measures **clockwise from 12 o'clock**.
  `dialValue(angle, mode, { inner, hour12, step })` turns that angle into an hour or minute.
- In 24-hour mode an **inner ring** holds 13–23 and 00, as in Material 3. The pointer's distance
  from the centre picks the ring, with the boundary halfway between the two radii.
- After you lift your finger on an hour, the dial **switches to minutes**.
- The dial is `aria-hidden`. The accessible controls are the two `role="spinbutton"` inputs
  (↑/↓ change the value, digits can be typed, Enter confirms) and the AM/PM toggle buttons. The
  dial is a pointer shortcut; it isn't needed to use the picker.

### 2.5 Popover on desktop, sheet on phones
| Window | Surface | Commit |
|---|---|---|
| ≥ 600 px | `WPopover` anchored to the field | a click on a day commits and closes |
| < 600 px | `WDialog sheet="always"` | selection is **staged**; Cancel / OK |

On a phone a mis-tap is likely and the sheet covers the field. Staging lets the user check the
choice before it is applied. On desktop an extra OK click would only slow people down. This
follows the same rule as `WSelect`'s sheet mode.

**Focus:** Alt+↓ opens the calendar from the field, as with a native `<select>`. Escape closes it
and focus **returns to the text field**.

---

## 3. Data table

### 3.1 The pipeline
`filter → sort → page`. Each step is a pure core function:

| Step | Function | Notes |
|---|---|---|
| Search | `filterRows(rows, query, keys, { format })` | accent- and case-insensitive (`normalizeText`). It searches the **formatted** text, so "€42,000" and "42000" both match. |
| Sort | `sortRows(rows, rules, { locale, compare })` | **stable** and multi-key; `Intl.Collator({ numeric: true })` gives natural order (Item 2 < Item 10); **empty values always last**, in both directions |
| Page | `paginate(total, page, size)` | clamps the page, returns `start/end/pageCount` |

**Why empty values go last in both directions:** when you sort by "Due date" descending, you want
the latest dates first. A block of blank rows at the top would hide the data you asked for.

### 3.2 Sort interaction
- Clicking a header cycles **ascending → descending → off**. "Off" is needed, because otherwise
  the user can never get the original order back.
- **Shift+click** adds or cycles a secondary key (`nextSort(rules, key, additive)`). Priority
  badges (1, 2…) appear when more than one key is active.
- The `<th>` gets `aria-sort` (`ascending`/`descending` for the primary key, `other` for secondary
  keys, `none` otherwise). The clickable element is a real `<button>` *inside* the header, because
  a `<th>` itself can't be focused.
- A polite live region announces "Sorted by Age, descending" and the result count after a search.

### 3.3 Selection
- Each row has its own checkbox. The header checkbox shows **three states** (none / some / all)
  and applies only to **the current page**. This is the safest default: "select all" never
  silently includes 10 000 rows the user hasn't seen.
- **Shift+click** selects a range from the last clicked row. The checkbox records Shift on
  `pointerdown`/`keydown`, because the `update:modelValue` event doesn't carry modifier keys.
- Selected rows get `aria-selected="true"` and a tinted background.

### 3.4 Phones: cards instead of a sideways-scrolling table
Below 600 px (`cardMode="auto"`), each row becomes a card:

- a title line (the column marked `primary`, or else the first column),
- a `<dl>` of label/value pairs for the other columns (unless `hideInCard`),
- a **"Sort by" `<select>` plus a direction button** in place of the hidden headers.

**Why:** a table that scrolls sideways on a phone hides columns off-screen. Users lose track of
which value belongs to which column, and the horizontal swipe fights with the browser's
back-swipe gesture. Cards repeat the column labels, so every value explains itself.

### 3.5 Large data
- **Pagination** (default 10 per page) or **virtual scrolling** (`virtual` + `height`). Virtual
  mode uses `useVirtualList` with `itemSelector: '.wk-data-table__row'`, and spacer rows above and
  below the visible window. The header is `position: sticky`.
- In virtual mode the table gets `aria-rowcount` (data rows + 1 for the header) and each row gets
  `aria-rowindex`. A screen reader then says "row 2 of 5001" instead of "row 2 of 20".
- **Server mode** (`manual` + `total`): the table does no local processing. It only emits
  `update:sort`, `update:search` and `update:page`.

### 3.5a Keyboard grid (`grid`, opt-in, December 2026)
Without `grid` the table is a plain `<table>`: its controls (sort buttons, checkboxes, cell links)
are in the Tab order and `row-click` is a pointer shortcut. `grid` applies the WAI-ARIA **data
grid** pattern instead (internal `useDataGrid.ts`):

| Key | Effect |
| --- | --- |
| Tab | Enters at the remembered cell and leaves the grid. The table has one tab stop, and the scroll region drops its own `tabindex`. |
| ← → (mirrored in RTL), ↑ ↓ | Move to the next cell, without wrapping. The header row is row −1. |
| Home / End | First / last cell of the row. With Ctrl or ⌘: the first header cell / the last cell of the last row. |
| PageUp / PageDown | A screenful of rows minus one (10 without layout). |
| Enter on a plain cell | `row-activate` (a click fires it too, after `row-click`). |
| Space on a plain cell | Toggles the row's selection; Shift+Space selects a range. |
| Enter / F2 on a cell with several controls or an editable one | Focus moves into its first control, which keeps its own keys. Esc / F2 bring focus back to the cell. |

- **What is focused.** A cell with exactly one non-editable control (the sort button, a
  checkbox, a link) is focused *as that control*, so its native Enter/Space work. Every other
  cell takes `tabindex` itself. Editable controls (text inputs, selects, sliders, comboboxes,
  radios) never take the cell's place, because arrows must keep moving the caret or value.
- **Why cells and not rows.** ARIA allows focusing a row only in a treegrid. A flat table posing
  as a tree would announce levels that don't exist.
- **State by position.** The active cell is stored as (row, column), not as an element. Sorting,
  searching, paging and virtual scrolling re-render the rows. A MutationObserver re-applies the
  tab stops, clamped when rows disappear and falling back to the header when the active row has
  scrolled out of a virtual window. Moving to an unrendered row calls `useVirtualList.reveal()`
  first. Checked in Chrome on 5,000 rows: Ctrl+End lands on `aria-rowindex` 5001 and stays visible
  below the sticky header.
- **Clean exit.** Each control's own `tabindex` is remembered (`data-wk-grid-tab`) and put back
  when `grid` turns off or the table switches to cards (`grid` applies to the table layout only).
- **Styles.** The focused cell gets an inset focus ring, so the scroll box can't clip it. Its row
  gets the focus state layer (`:has(:focus-visible)`), so the row being acted on is obvious.
- **ARIA.** `role="grid"`, `aria-multiselectable` when selectable, and `aria-selected` on rows
  (now valid, since the rows are grid rows).

### 3.6 Pagination
- **The number of items is constant.** `paginationItems(page, count, siblings, boundaries)`
  always returns `2·boundaries + 2·siblings + 3` slots. An ellipsis fills the place of hidden
  pages. If the button count changed as you paged, the "next" button would move under your
  finger.
- It is a `<nav aria-label>` landmark. The current page has `aria-current="page"`.
- **Keyboard:** ← → move focus between buttons (mirrored in RTL). **Home/End** jump to the
  first/last page, and focus follows the *new current page*. The buttons are re-labelled in
  place, so without that, focus would stay on whatever number now occupies the slot. (This bug
  was caught by a test; see §8.)
- On phones it shows ‹ "Page 3 of 20" › with 48 px arrows.

---

## 4. Forms: when to show errors

### 4.1 The policy
Showing errors too early is hostile: typing "a" into an email field and immediately being told
"invalid email" makes users feel scolded. Showing them too late is also bad: after a submit,
users have to hunt for what went wrong.

WaveKit uses **"reward early, punish late"**, in four rules:

1. **Before the first blur:** no error, however invalid the partial input looks.
2. **After blur** (or after a submit attempt), the field's error appears.
3. **Once an error is showing**, the field re-validates on **every input**, so the message
   disappears the moment the value becomes valid. The user doesn't have to leave the field to
   find out they fixed it.
4. **On submit:** validate everything, show every error, and **focus the first invalid field**
   (or, with `summary`, focus a linked error summary at the top of the form; this is the GOV.UK
   pattern).

These rules are pure functions in core (`shouldShowError`, `shouldValidateOnInput`), so every
adapter behaves identically. `validateOn: 'input' | 'blur' | 'submit'` changes *when the first
validation happens*. Rule 3 applies in all modes.

### 4.2 Rules
- `rules.required / minLength / maxLength / pattern / email / min / max / integer / sameAs / after / before`
  (`after`/`before` compare ISO dates), plus any
  function `(value, values) => true | 'message' | Promise<…>`.
- **Only the first error is shown.** A list of five problems under one field is noise. Fixing one
  problem reveals the next.
- **Async rules** (e.g. "username taken") are race-safe. Each field counts its validation runs,
  and a result from an older run is ignored. Without this, typing "taken" and then "free" quickly
  could finish with the stale "taken" error.
- **Server errors** (`setErrors`) are shown immediately and are cleared when the user edits that
  field.

### 4.3 Length is measured in graphemes ⚠️
`'👨‍👩‍👧'.length === 8` in JavaScript (UTF-16 code units), and `[...'👨‍👩‍👧'].length === 5`
(code points). A user sees **one** character. Using either number for `minLength`/`maxLength`
gives wrong answers for emoji, flags, Devanagari, Thai and many other scripts.

WaveKit counts with `Intl.Segmenter` (`graphemes()` in `core/motion/text.ts`, already used for
text reveal). A test that set a minimum length of 2 on a family emoji caught this bug.

### 4.4 API
```ts
const form = useForm({
  initialValues: { email: '', password: '' },
  rules: { email: [rules.required(), rules.email()], password: [rules.minLength(8)] },
  onSubmit: async (values) => api.signUp(values), // values is a plain deep copy
})
```
```vue
<WForm :form="form" summary :field-labels="{ email: 'Email', password: 'Password' }">
  <WTextField v-bind="form.field('email')" label="Email" />
  <!-- form.field() returns name, modelValue, onUpdate:modelValue, onBlur, error -->
</WForm>
```
- `WForm` renders `<form novalidate>`. Enter submits natively, and WaveKit's messages replace
  the browser's tooltip bubbles. While submitting, the form has `aria-busy`.
- Custom inputs use `useField(name)` → `{ value, error, blur, binding }`.
- `isDirty`, `isSubmitting`, `isValidating`, `reset()` are all reactive.

---

## 5. File upload

| Path | Notes |
|---|---|
| Drop zone | uses a **dragenter/dragleave counter**. A boolean flickers, because every child element fires its own enter/leave events. |
| Browse button | a real `<button>` opens a hidden `<input type="file">` (`tabindex=-1`, `aria-hidden`), so there is only one tab stop |
| Paste | Ctrl/⌘+V of files or screenshots inside the component |
| Camera | a "Take photo" button with `<input accept="image/*" capture="environment">`, shown only on **touch devices** (`(any-pointer: coarse)`) when `accept` allows images |

- **Re-validate everything.** Drag-and-drop and paste bypass the file picker's `accept` filter,
  so `validateFiles` checks type (MIME wildcards *and* extensions, case-insensitive), size and
  count for every path.
- **Every rejection is explained per file** in a polite live region ("c.pdf: larger than 1 kB").
  A silent rejection reads as a broken component.
- Sizes use **decimal** units (`formatBytes`: 1 kB = 1000 B), matching what operating systems
  show in file managers. Numbers are formatted for the locale.
- Thumbnails use `URL.createObjectURL`, and the URLs are **revoked** when a file is removed or the
  component unmounts. Otherwise each file keeps a full-size image alive in memory.
- The input's value is reset after each pick, so choosing the same file again still fires `change`.
- Uploading is the app's job. The component only takes `progress(file)` and `fileError(file)`
  callbacks and shows a `WProgress` bar or an error for each file.

---

## 6. Stepper

- Steps are an `<ol>`. The current step has `aria-current="step"`, and visually hidden text gives
  the position and state ("Step 2 of 4: Payment, error").
- **Linear mode:** the user can go back to any earlier step or forward to the next one only.
  Steps they can't reach yet are rendered as a `div`, not a disabled button, so they aren't tab
  stops that do nothing.
- **Focus moves to the new panel** (`tabindex=-1`, labelled by its step header) when the step
  changes. Without that, keyboard and screen-reader users stay on a "Continue" button that may
  no longer exist.
- Horizontal mode slides panels in the direction of travel (`out-in`). Vertical mode, the default
  on phones, expands the panel under its header.

---

## 7. Skeleton

- A skeleton **mirrors the shape of the content that will load**. Users perceive this as faster
  than a spinner, and the layout doesn't jump when the data arrives.
- Shapes: text lines (the last line is 60% wide), rect, rounded, circle.
- The skeleton is `aria-hidden`. Put `aria-busy="true"` on the region being loaded instead
  (`WDataTable` does this).
- Under reduced motion the shimmer is replaced by a static tone. In RTL the wave runs right to left.

---

## 8. Lessons learned (bugs the tests caught)

| Symptom | Cause | Fix |
|---|---|---|
| `minLength(2)` accepted "👨‍👩‍👧" | length counted code points | count graphemes with `Intl.Segmenter` |
| `DataCloneError` on submit | `structuredClone` can't clone a Vue reactive Proxy | deep-`toRaw` before cloning (`unwrap` in `useForm`) |
| Sort announcement said "ascending" after the second click | with a parent `v-model`, a `defineModel` ref updates **a tick later**, so reading it right after writing returns the old value | compute the new value into a local, then assign it and read the local |
| Home/End in pagination left focus on "Page 17" | the buttons are re-labelled in place, so focus stays on the same element even though its number changed | after navigation, focus `[aria-current="page"]` on `nextTick` |
| Stepper focused the old panel | with `mode="out-in"` the new panel mounts only after the old one has left | try on `nextTick`; if the panel isn't there yet, the transition's `@enter` hook focuses it |
| Generic SFC (`<script setup generic="T">`) broke `Meta<typeof C>` in stories | Storybook's component type expects a non-generic component | cast it in the story file: `Table as unknown as DefineComponent<any>` |

---

## 9. Checklist for new data and form components

- [ ] Values cross the component boundary in a serialisable, time-zone-free format (ISO).
- [ ] Locale decides order, first weekday, 12/24 h and digits, and every one has a prop override.
- [ ] Typing is supported wherever it is faster than picking.
- [ ] Desktop surface is a popover; phone surface is a sheet with explicit confirmation.
- [ ] Errors follow the timing policy; invalid input is kept, never silently erased.
- [ ] Large collections: constant pagination width, or virtualisation with `aria-rowcount`.
- [ ] Every rejection or async state is announced in a live region that exists before it changes.
- [ ] Focus is moved deliberately after any change that replaces content.
