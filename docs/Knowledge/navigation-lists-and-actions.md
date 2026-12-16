# Navigation, Lists, Search and Expressive Actions

> What we learned building v0.2 items 6–8 and the open work from items 1–2: cascading submenus, virtualised listboxes, the editable combobox, adaptive navigation, swipeable lists and M3 Expressive action buttons.
> Every rule here is enforced by a test in `packages/*/test`. File names are given so you can read the implementation next to the explanation.

_Last updated: 2026-12-06_

---

## 1. Cascading submenus (`WMenu` with `children`)

### 1.1 The interaction contract

| Input | Behaviour |
|---|---|
| Mouse hover | The submenu opens after **120 ms** of hover intent. Without the delay, sweeping the cursor down a menu flashes every submenu. Hover moves *highlight* only, never DOM focus, so the screen reader is not spammed. |
| Mouse leaves toward the submenu | A **300 ms grace period** keeps it open; entering the submenu surface cancels the close. This replaces the classic "safe triangle" with something far simpler that covers the same diagonal trip. |
| Tap / click | Toggles. Touch has no hover, so the first tap must open. |
| → (← in RTL), Enter, Space | Open and focus the first child. |
| ← (→ in RTL), Escape | Close **one level** and refocus the parent item. |
| Tab | Closes the whole chain (focus is leaving the menu system). |
| Selecting a leaf | One `select` event from the **root** menu, the whole chain closes, focus returns to the trigger. |

ARIA: the parent item gets `aria-haspopup="menu"` and `aria-expanded`. The chevron is mirrored in RTL.

### 1.2 Layered light dismiss (`core/src/dom/dismiss.ts`)

Nested surfaces broke the original "only the top layer listens" logic: a press inside the *parent* menu must close the submenu but not the parent. The fix is a **stack walk** on pointer-down:

```
for layer from top to bottom:
  if the press is inside this layer → stop
  else → dismiss this layer and continue
```

Escape still closes only the top layer (and is skipped if a handler already called `preventDefault`). Shared document listeners are installed only while at least one layer is open.

### 1.3 Teleport drops `dir`

Popovers are teleported to `<body>`, so they leave any `dir="rtl"` subtree. `getComputedStyle(list).direction` inside the popover returned `ltr` in an Arabic page. **Every teleported surface (popover, tooltip, dialog, drawer) copies `getDirection(anchor)` onto its root `dir` attribute** when it opens. `getDirection` reads the nearest `[dir]` attribute, then the computed `direction`, then falls back to `ltr`.

---

## 2. Virtualised listboxes (`core/src/dom/virtual.ts`, `useVirtualList`)

### 2.1 When and how

- `virtual: boolean | 'auto'`; `'auto'` turns it on above **100 options**. Below that, rendering everything is cheaper than the bookkeeping and keeps browser find-in-page working.
- Fixed row height (48 px; 56 px rows in the phone bottom sheet). Fixed heights make the maths O(1) and avoid measuring. Variable heights are a v0.3 problem.
- `computeVirtualRange(count, itemSize, scrollOffset, viewport, overscan = 6)` returns `{ start, end, before, after, total }`. `before`/`after` are the heights of two `role="presentation"` spacer `<li>`s, so the scrollbar is correct and the list scrolls natively (momentum, scroll chaining and scrollbars all work).
- Overscan of 6 rows each way hides blank flashes during fast flicks on phones.

### 2.2 The `aria-activedescendant` trap

With virtual focus, `aria-activedescendant` must point at an element that **exists**. If keyboard navigation moves to row 950 while only rows 0–20 are rendered, the attribute points at nothing and screen readers go silent.

Rule: `reveal(i)` **synchronously** updates the range to include row `i` *before* the active id changes, then scrolls it into view `block: nearest`. Tested with End on a 1000-item list.

Rendered rows get `aria-setsize` (total count) and `aria-posinset` (1-based index) so assistive tech still says "item 950 of 1000".

---

## 3. Text search (`core/src/utils/search.ts`)

`matchText(label, query)` → `{ score, ranges }`:

| Score | Meaning | Example (query "ber") |
|---|---|---|
| 4 | exact | "Ber" |
| 3 | prefix | **Ber**lin |
| 2 | word prefix | Lake **Ber**ryessa |
| 1 | substring | Heidel**ber**g |

- **Accent- and case-insensitive**: both strings are NFD-normalised and diacritics stripped, so "zur" finds "Zürich" and "sao" finds "São Paulo". Ranges map back to the **original** string so highlighting is correct even when normalisation changed lengths.
- Prefers a word-boundary occurrence over an earlier mid-word one.
- `filterByText` sorts by score and is **stable** for ties, so the author's order breaks ties (often alphabetical or by popularity).
- `highlightSegments` turns ranges into `{ text, match }[]` for rendering `<mark>` without `v-html`.

---

## 4. Editable combobox (`WCombobox`)

Pattern: WAI-ARIA APG "combobox with listbox popup, **list autocomplete with automatic selection**".

| Behaviour | Why |
|---|---|
| Filters only after the user types | Opening a filled combobox shows the **whole list** with the current value highlighted. Otherwise a user who wants to change "Berlin" sees only "Berlin". |
| Best match is pre-highlighted | Enter accepts it. This is the fast path for keyboard users. |
| Enter never submits the form while the list is open | Pressing Enter to pick an option must not send a half-filled form. |
| Escape: close first, then revert the edit | Two-step undo, matching native `<input list>` and the APG. |
| Tab accepts the active match | Unless `allowCustom` is set, in which case the typed text wins. |
| Blur commits | An exact label match (any case) selects it; custom text is kept if allowed; empty → `null`; otherwise the text reverts. The visible text and the value can never silently disagree. |
| Result count in a polite live region, debounced 400 ms | "4 results available" without chattering on every keystroke. |
| Server mode: `:filter="false"` + `@search` (debounced 200 ms) + `loading` | The component doesn't filter; the app fetches. The story shows dropping stale responses with a sequence number. |
| Virtualised like `WSelect` | 10 000 options stay smooth. |

---

## 5. Adaptive navigation

### 5.1 One destination model, four presentations

The bar, rail and drawer share one destination model (the `NavItem` data shape) rendered by their shared engine **WNavCore** (internal, dual-mode: the Material branch since the trio's default mode was restored — see kits-and-contracts.md §6): `aria-current="page"`, a button or link (`href`, or `to` for a router link), badges with accessible labels, disabled via `aria-disabled` (still focusable and discoverable), and the same motion: the active pill **grows from the centre** (`scaleX(0.3) → 1`) on a fast spatial spring while the icon switches outlined → filled. (The separate `WNavItem` component existed until the req-50 rewrite folded the markup into WNavCore; the data API and every semantic below are unchanged.)

**Router links (`to`).** An item with `to` renders the app's `NuxtLink` / `RouterLink` (resolved with `resolveRouterLink()` from `src/utils/router-link.ts`, shared with WBreadcrumbs), or a plain `<a href>` for a string `to` when there is no router. An object `to` without a router stays a button that selects. `aria-current` always follows the container's `v-model`; RouterLink's own `aria-current` is overridden, so bind `v-model` to the route. A Ctrl/⌘/Shift/Alt-click on a link opens it elsewhere and is **not** a selection: no `select`, the model stays, and a modal drawer stays open. A disabled item is always an `aria-disabled` `<button type="button">`. Before this change, a disabled `href` item had no `type` and would submit a surrounding form.

**Drawer `sections`.** `sections: { label?, items }[]` follow the top-level `items`. Each section starts with a divider (decorative `<hr aria-hidden>`, except before a first section with no items above it) and an optional `h3` headline styled like the drawer title (M3 title-small, on-surface-variant). A labelled section is a `role="group"` named by its headline. An unlabelled one gets no role, since there is nothing to name it. One `v-model` covers every section, and the modal drawer focuses the current destination wherever it is.

**Why the destination stays internal (decided December 2026; the markup has lived inside WNavCore since the req-50 rewrite).** A public item would have to be wired up by hand: `active` from the model, the right `layout`, labels-on-select in the bar, closing a modal drawer on select, and reselect events. Each of those is easy to get subtly wrong, and all of them are already right inside the containers. Users needed a public item for two things: client-side routing and grouped drawer destinations. `to` and `sections` cover both in the data API, which also keeps a future React port to the same `NavItem` shape. If a real case appears that neither covers (custom content inside a destination, for example), the `icon` slot and the drawer's default slot come first. Exporting the item would be an additive change later; un-exporting it would be breaking.

| Window size class | `WNavigationScaffold` shows |
|---|---|
| compact (< 600 px) | bottom `WNavigationBar` + `WAppBar` |
| medium (600–839) | collapsed `WNavigationRail` |
| expanded (840–1199) | rail, expandable with a menu button (`aria-expanded`) |
| large / xlarge (≥ 1200) | expanded rail (labels inline) by default |

The selection is one `v-model`, so it survives every breakpoint change. Crossing a breakpoint resets the manual expand/collapse choice to the new default. The scaffold adds a **skip link** (first tab stop) and a `main` landmark.

### 5.2 Scroll-linked bars (`core/src/dom/scroll-behavior.ts`)

A pure reducer `nextBarScrollState(prev, y, options)` drives the app bar and navigation bar:

- **Hide on scroll uses a direction accumulator.** Distance is summed only while the direction stays the same and resets when it flips. The bar hides after `threshold` (24 px) of continuous downward scroll and reappears after 24 px upward. Trackpad inertia and iOS rubber-banding produce small alternating deltas, which never reach the threshold, so **the bar never flickers**.
- Always visible inside the top zone (64 px). Negative `scrollY` (overscroll bounce) is clamped to 0.
- `elevated` = content is under the bar → tonal surface + shadow.
- `progress` (0 → 1 over the headline height) drives the **collapsing large app bar** entirely in CSS through a `--_p` custom property. JavaScript only writes one number per frame (scroll events are coalesced with `requestAnimationFrame`).
- Reduced motion still hides the bar (that is about screen space, not decoration) but without the slide.

### 5.3 Modal drawer gestures

- Modal dialog semantics: focus trap starting on the **current destination**, focus restore, scroll lock and Esc. Esc is handled on the panel, so a dialog opened on top of the drawer receives it first.
- **Swipe toward the edge closes**: an axis lock after 4 px (vertical intent scrolls the list), 1:1 tracking, close when distance > 30 % or there is a flick of 0.6 px/ms in the closing direction, and rubber banding when pulled inward. The closing direction flips in RTL.
- Edge-swipe-to-*open* is intentionally **not** implemented: on iOS and Android the screen edge belongs to the system back gesture.

---

## 6. Lists with swipe actions (`WList`, `WListItem`, `WDivider`)

### 6.1 Anatomy

- 1 / 2 / 3 lines → 56 / 72 / 88 px minimum heights (M3). Line count is inferred from the content (overline, supporting text) or forced with `threeLine`.
- An `@click` listener makes the row a `<button>` automatically; `href` makes it a link (with `aria-current="page"` when `active`); otherwise it is a plain `div` inside the `li`. **Never nest interactive controls inside an interactive row** (a switch inside a button row is invalid HTML and confuses screen readers). Put the switch in a non-interactive row's trailing slot instead.

### 6.2 Swipe physics and feedback

| Phase | Behaviour |
|---|---|
| Start | Touch and pen only by default (`swipeWithMouse` opts in: mouse drags select text). Axis lock after 4 px with a 1.2× horizontal bias; `touch-action: pan-y` lets vertical scrolling stay native. |
| Drag | The row follows the finger 1:1. A side without an action rubber-bands (`√d · 2`) instead of revealing an empty background. |
| Armed | Past **40 %** of the width, the background takes the action colour, the icon pops (`scale 0.85 → 1.12` on a spatial spring) and Android gives a **10 ms haptic tick** (`navigator.vibrate`). Dragging back disarms. |
| Release | Commit on distance or flick, using the same `shouldDismiss` helper as sheets, snackbars and drawers, so the thresholds feel identical everywhere. A click is suppressed after a drag. |
| Commit | Dismissing actions fly out (180 ms accelerate), *then* emit `action`; the parent removes the item. `dismiss: false` actions (mark read, pin) snap back immediately. |
| Collapse | `WList` animates the removed row's **height to 0** with WAAPI, so the rows below glide up rather than jump. Insertions expand in. Under reduced motion both are instant. |

### 6.3 Never swipe-only

Swipe is invisible and impossible for keyboard, mouse and many assistive-tech users. Every swipe action is **also a real button**:

- It is always in the accessibility tree.
- It is visually revealed on keyboard focus (`:focus-within`) and on hover with a fine pointer.
- It is clipped (not `display: none`) when hidden, so it stays focusable.
- `action` reports `via: 'swipe' | 'button'` for analytics.

---

## 7. Expressive actions

### 7.1 Shape-shifting button group (`WButtonGroup`)

- **Standard**: pressing a button widens it (padding ×1.3) while its immediate neighbours yield (×0.7), selected with CSS only: `[data-pressed]`, `[data-pressed] + .wk-button` and `.wk-button:has(+ [data-pressed])`. All three animate on the *same* fast spatial spring, so the row behaves like one connected physical object. Icon-only buttons change `inline-size` instead.
- **Connected**: 2 px gaps, small inner corners and full outer corners; the **selected** segment morphs to a full pill.
- Selection is exposed as toggle buttons with `aria-pressed` in a labelled `role="group"`. `mandatory` keeps one selected; multiple selection returns values in item order, not click order.

### 7.2 Split button

Two real buttons (the action + a menu toggle with `aria-haspopup="menu"` / `aria-expanded` and an accessible name). Opening the menu **morphs the trailing segment into a circle** and rotates the chevron 180°, so the control visibly becomes the thing that is open.

### 7.3 FAB, extended FAB, FAB menu

- Sizes 40 / 56 / 80 / 96 px (the M3 Expressive set). The small FAB gets an invisible hit-area extension to 48 px.
- **Extended ↔ collapsed without measuring**: the FAB is a two-column grid, `[icon] [label]`, and the label column transitions `0fr ↔ 1fr`. The icon never moves; the label unrolls. When collapsed, the label becomes the `aria-label`, so the name never disappears.
- `collapseOnScroll` reuses the scroll-behaviour reducer: the FAB folds while you read and unfolds on scroll up.
- Enter: scale 0.4 + rotate −45° → rest on a spatial spring; exit: a quick emphasized-accelerate. Exits are always faster than entrances.
- **FAB menu**: the icon cross-rotates into ✕, and the FAB turns primary and fully round. Actions spring out of the FAB corner with a 30 ms stagger (nearest first) and fold back in reverse order (20 ms). The list stays rendered while closing (`[hidden]` + delayed `visibility`) so the fold-back can play, while it is removed from the tab order and accessibility tree at once.

---

## 8. Testing techniques learned

- **Velocity tests need real elapsed time.** Synthetic pointer events dispatched in one tick have near-identical timestamps, so any movement reads as a huge flick. To test "dragged back slowly → snap back", wait > 100 ms (the tracker's window) between moves.
- **Fake timers + `await setTimeout` deadlock.** A helper that awaits a real `setTimeout` hangs under `vi.useFakeTimers()`. Use `vi.useFakeTimers({ shouldAdvanceTime: true })`.
- **Props spread after a binding override it.** In a test wrapper, `h(C, { open: ref.value, ...props })` with `props.open = false` freezes the prop. Use a getter (`get open() { return ref.value }`) for reactive overrides.
- **Root `<Transition>` components mount as `transition-stub`.** Query the inner element (`w.find('.wk-fab')`) rather than `w.element`.
- **An explicit `:aria-label="x"` after `v-bind="$attrs"` wins even when `x` is `undefined`.** Compute the final value from `useAttrs()` instead.
