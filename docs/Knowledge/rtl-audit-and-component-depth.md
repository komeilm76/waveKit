# RTL audit and component depth (December 2026)

Two batches of work: an RTL audit of every Storybook story, and a pass that brings five components
up to (or past) the depth of their Vuetify counterparts: WTreeView, WBreadcrumbs, the snackbar
(new `WSnackbarQueue`), WSwitch and WListItem swipe actions.

## 1. RTL audit

**Method.** A headless-Chrome script loaded all 282 stories with `dir=rtl`. It flagged elements whose
box or text order did not mirror. 49 stories were flagged; most were story artefacts (hard-coded
RTL stories, bidi log text, template padding), the rest were real bugs.

**Rules this produced**

| Content | Direction in RTL |
|---|---|
| Numbers, `hh:mm`, OTP codes, keyboard shortcuts | Always read LTR (an isolated LTR group) |
| AM/PM, labels, surrounding layout | Follow the page direction |
| Typed text in inputs | `unicode-bidi: plaintext`, aligned to the page direction |

- **WNumberFlow** lays its digits out with `visualNumberParts` (core `motion/number.ts`). That
  function reorders parts the way the bidi algorithm would for RTL-marked formats, and keeps the
  place-value keys of digit runs intact. Intl facts it relies on: `ar-u-nu-arab` puts an ALM before
  the minus; `fa-IR` uses an LRM; `he-IL` currency uses RLMs.
- **Scroll lock** reserves the scrollbar gutter with `scrollbar-gutter: stable`, which follows the
  writing direction. Only engines without it (Safari < 18.2, whose scrollbar is always on the
  right) fall back to adding the width to `padding-right`.
- **Time panel**: `.wk-time-panel__hm` is `direction: ltr`; the AM/PM group sits outside it.
- **Guard test** `test/rtl-css.test.ts` bans physical inline properties (`left`, `margin-right`…)
  in core CSS unless the rule is inside a `:dir()` selector or the file is in its `ALLOWED` map.

**Lesson (breadcrumbs, found in the second batch).** `›` (U+203A), `<`, `>`, `(` and `[` are
*Bidi_Mirrored*: the browser already draws `›` as `‹` in RTL text, CSS-generated content included.
The old `:dir(rtl)::before { transform: scaleX(-1) }` flipped it back, so the chevrons pointed the
wrong way in RTL. Never mirror a mirrored glyph; mirror only icons (SVG) that have no text
semantics.

## 2. WListItem swipe actions

- `revealedAtEnd` reports which side is open; `swipeWithMouse` defaults to true (desktop users can
  drag too); native `dragstart` is blocked so links and images don't start an HTML drag.
- A swipe that doesn't commit slides back; the click that follows a drag is swallowed with core
  `suppressNextClick`; the trailing action fades in with the distance.

## 3. WTreeView

- **Any data shape**: generic `T`; `itemValue` / `itemTitle` / `itemChildren` / `itemDisabled`
  take a key or a function.
- **Selection strategies** (`selectStrategy`): `independent` (default), `leaf`, `classic` (cascading
  tri-state; the model stores leaf ids) and `trunk` (cascading; a fully checked branch is stored as
  its parent id). Cascades never change disabled rows; disabled rows still show an inert checkbox.
  Cascade modes use `aria-checked` (with `mixed`); the others use `aria-selected`.
- **Activation** (`activatable`, `v-model:activated`, `aria-current`); **`openStrategy="single"`**
  (accordion); `openOnClick` defaults to "only when the row has no other action".
- **Search** (`search`, `customFilter`): matching rows and their ancestors stay; ancestors open
  without writing to `v-model:opened`; matches are wrapped in `<mark class="wk-tree__match">`.
- **Lazy loading** errors: the row gets `--error` and an `aria-describedby` message, collapses, and
  retries when opened again.
- `lines` draws guides; `reveal(id)`, `open(id)`, `select(id)` are exposed; if the focused row
  disappears, focus moves to its nearest visible ancestor (only if focus was in the tree).
- Pitfall: a `defineModel` ref still holds the old value right after a write, so several writes in
  one tick lose data. The tree keeps a local snapshot (`curOpened()` / `writeOpened()`).

## 4. WBreadcrumbs

- `icon` (inline SVG) and `hideTitle` (icon-only crumb; the title stays the accessible name);
  a `prepend` slot.
- `to` renders `NuxtLink` / `RouterLink` when the app registers one (resolved without warnings),
  otherwise `<a href>`.
- `maxItems="auto"` measures each crumb once and then fits arithmetically on every resize, hiding
  only as many middle crumbs as needed (server render shows all).
- `collapse="menu"`: "…" opens a WMenu of the hidden crumbs as **real links** (middle-click and
  "open in new tab" work). WMenu closes, and unmounts its items, *before* it emits `select`, so
  keyboard selection navigates with `$router.push(to)` or `location.assign(href)` instead of
  clicking a link that no longer exists. A pointer click on the link itself is not repeated.
- `expand()` focuses the first revealed crumb even with a custom `item` slot: its first focusable
  element, or a temporary `tabindex="-1"` on a static crumb, so focus never drops to `<body>`.
- `maxItemWidth` (default `24ch`); a truncated link shows its full title while it has keyboard focus
  (tooltips need a mouse).

## 5. Snackbar: named holds and `WSnackbarQueue`

**Bug.** The queue's `dismiss()` reset its pause counter, but the host's hover/focus flags stayed set,
because a removed element fires no `pointerleave` or `focusout`. Three failures followed:

1. After closing a message under the mouse, the **next message never paused on hover**.
2. After using the action button, the next message never paused on focus.
3. A message promoted while the **tab was hidden started its timer in the background** and could
   expire unseen (WCAG 2.2.1).

There was also a fourth: unmounting a host while hovered left a shared queue paused for ever.

**Fix.** `pause(hold?)` / `resume(hold?)`: a *named hold* (`'hover'`, `'focus'`, `'drag'`,
`'hidden'`) is idempotent per name and survives message changes. Unnamed calls stay counted and
still end with their message. The host releases its hover/focus/drag holds when its element is
replaced, and all holds on unmount; focus moving between buttons inside one message keeps the hold.
Each host prefixes its hold names with its own id, so two hosts on one shared queue can't release each other's holds. `queue.paused` reports the state.

**`WSnackbarQueue`**: `<WSnackbarQueue v-model="messages" />`. The array is an inbox: items are
taken out as they arrive (the model returns to `[]`), so the same text can be pushed again later.
It has its own queue (not the global `useSnackbar()` one), emits `dismiss(toast, reason)` /
`action(toast)`, accepts a `closable` default, and exposes `dismiss`, `clear` and `queue`.

## 6. WSwitch

- **Forms**: the hidden input used to submit `name=` while off. Like a checkbox, it now submits
  `value` (default `on`) only while on **and enabled**, and returns to its initial value on form
  `reset`. React got the same fix (the parity suite keeps the DOM identical).
- `trueValue` / `falseValue` (generic model), `readonly` (`aria-readonly`, stays focusable),
  `loading` (spinner in the thumb, `aria-busy`, no toggling; the spinner slows under reduced
  motion but keeps turning), `hint` (support text; an `error` message replaces it).
- No indeterminate state, deliberately: `role="switch"` has no `mixed` value in ARIA, so a
  three-state switch would be announced as off. Use WCheckbox.
- Typing pitfall: in a generic SFC, `defineModel<T>({ default: false as unknown as T })` fails
  because `DefineModelDefault<T>` can't resolve; use `as never`. vue-tsc wraps the generic, so
  `as T` inside the script can name a different `T` (TS2719).

## Test notes

- CSS-only behaviour (truncation width, focus un-truncation, chevron mirroring, the `hh:mm` LTR
  group, the switch hover/spinner rules) is asserted by reading the stylesheet, because DOM tests
  pass regardless.
- `WSnackbar.test.ts` runs real transitions: a leaving message stays in the DOM during its exit, so
  queries skip `.wk-snackbar-leave-active`.
- WMenu tracks its own active index; tests move it with arrow keys, not `focus()`.
- Totals after both batches: 2598 tests in 112 files; 80 Vue components (meta).
