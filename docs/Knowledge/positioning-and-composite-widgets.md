# Positioning, Overlays & Composite Widgets

> What we learned building WaveKit v0.2's interactive layer: Popover, Menu, Select, Radio,
> Chips, Snackbar, Badge, Avatar and wavy Progress. Each section gives **the rule**, **why**,
> and **where it lives** in the code.

_Last updated: 2026-12-06 · Applies to: `@wavekit/core` `dom/position.ts`, `dom/dismiss.ts`,
`dom/list-navigation.ts`, `dom/gesture.ts`, `feedback/toast-queue.ts`, `shapes/wave.ts`,
`utils/text.ts` and the Vue components that use them._

---

## 1. Anchored positioning

### 1.1 The algorithm (`computePosition`)

A pure function: `(anchorRect, floatingSize, viewportRect, options) → { x, y, side, align, placement, maxHeight, maxWidth, width, origin }`.
It needs no DOM, so it is unit-tested with plain numbers and shared by every framework adapter.

| Step | What it does | Why |
|---|---|---|
| 1. **Place** | Puts the surface on the requested `side` (`top/bottom/left/right`) with `offset` (default 8 px), aligned `start/center/end` on the cross axis. | Placements are written `side-align` (`bottom-start`), the same vocabulary as Floating UI and the CSS Anchor Positioning spec. |
| 2. **Flip** | If the surface does not fit on the main side **and** the opposite side has more room, use the opposite side. | Flipping into an even smaller space makes things worse, so the comparison is relative. |
| 3. **Size** | `maxHeight` / `maxWidth` = space available on the chosen side minus `padding`. | Long menus and selects **scroll inside** instead of running off-screen. This matters most on landscape phones. |
| 4. **Shift** | Clamps the cross-axis coordinate into `[viewport.start + padding, viewport.end − padding − size]`. | Menus opened from a button at the screen edge stay fully visible. |
| 5. **Origin** | `transform-origin` = the anchor's centre, expressed in the surface's own coordinates (e.g. `50px 0px` for a surface below its anchor). | The open animation **grows out of the trigger**. This is what makes overlays feel physically connected. |

`matchWidth` makes the surface at least as wide as the anchor (Select needs this).

### 1.2 The viewport is the *visual* viewport

`getViewportRect()` reads `window.visualViewport` when available, not just `innerWidth/innerHeight`.
On phones the visual viewport shrinks when the **on-screen keyboard** opens or the user
**pinch-zooms**, and its `offsetTop` / `offsetLeft` move. Using the layout viewport would place
menus under the keyboard. A unit test covers a pinch-zoomed viewport with `y = 500`.

### 1.3 Keeping it positioned (`autoUpdate`)

- Recomputes on `scroll` (capture phase, so **any** scrolling ancestor counts), `resize`, `visualViewport` `resize`/`scroll`, and `ResizeObserver` on both the anchor and the surface.
- All triggers are **coalesced into one `requestAnimationFrame`**, so there is at most one layout read per frame, however many events fire.
- The first `update()` runs synchronously. In Vue the watcher uses `flush: 'post'`, so it runs after the DOM patch and before paint: no frame at `(0, 0)`.
- When measuring the surface, temporarily clear the `max-height` we applied earlier. Otherwise a list that was clamped once stays clamped forever (`useFloating`).

### 1.4 Teleport + `position: fixed`

Surfaces are teleported to `<body>` and positioned with `position: fixed` in viewport coordinates.
This escapes `overflow: hidden` and `transform` ancestors (a transformed ancestor creates a new
containing block for fixed elements, a classic bug). The cost is theme context, covered in §6.

> **Future:** CSS Anchor Positioning (`anchor-name`, `position-try`) will eventually replace
> most of this. Keep `computePosition` as the fallback; the API (side/align/flip/shift) was
> chosen to map onto it.

---

## 2. Light dismiss & layering (`onDismiss`)

| Rule | Implementation |
|---|---|
| Close on **pointer-down outside**, not on click. | `pointerdown` in the **capture** phase on `document`. Waiting for `click` lets a drag that starts inside and ends outside close the menu, and fires after the outside target has already reacted. |
| "Inside" includes the trigger. | `inside: () => [surface, anchor]`. Otherwise clicking the trigger closes the menu (outside), then the click handler re-opens it. |
| Shadow DOM safe. | Uses `event.composedPath()` instead of `contains(target)`. |
| **Escape closes only the top-most layer.** | Module-level layer stack. A Select inside a Dialog closes the Select first, then the next Escape closes the Dialog. |
| Optional focus-out dismissal. | `closeOnFocusOut` for non-modal popovers whose content should not stay open when the user Tabs away. |
| Focus restoration depends on **how** it closed. | Escape, selection or toggle → focus returns to the trigger. Pointer-down outside → **no** restore; the user's focus is going where they clicked, and stealing it back is hostile. |

---

## 3. Three focus models, and when to use each

| Model | Used by | How | Why this widget |
|---|---|---|---|
| **Native radio group** | `WRadioGroup` | Real `<input type="radio">` elements sharing one `name`. | The browser already implements one tab stop, Tab to the checked radio, arrows that move **and** select, wrap-around and RTL, in every AT combination. Reimplementing it is pure risk. |
| **Roving focus (real DOM focus)** | `WMenu`, `WTabs` | Items are `tabindex="-1"`; arrow keys call `.focus()` on the next item. | Menu items are actions; real focus gives the clearest screen-reader announcement and `:focus-visible` styling for free. |
| **`aria-activedescendant` (virtual focus)** | `WSelect` | DOM focus stays on the `role="combobox"`; the "current" option is referenced by id. | The caret, typeahead and the field's label and description remain attached to one element, matching the APG select-only combobox pattern. It also allows a future editable combobox without changing the model. |

Shared helpers (`dom/list-navigation.ts`):

- `findEnabledIndex(isDisabled, length, from, step, loop)` skips disabled items. It uses `from = -1` / `from = length` for "first" / "last", and returns `from` unchanged if everything is disabled, so a broken list can never loop forever.
- `navigationIntent(key, orientation, rtl)` maps keys to `next/prev/first/last`. In RTL a horizontal ArrowRight means **previous**.
- **Typeahead** (`createTypeahead(500)`):
  - Characters typed within 500 ms accumulate ("bl" → Blueberry).
  - Repeating the *same* letter cycles through matches (`a`, `a` → Apple, Apricot), which is how native selects behave.
  - The search starts *after* the current item.
- `isTypeaheadKey` rejects Space (that is "activate"), modifier chords and named keys.
- **Mouse hover moves focus** in menus (`pointermove` with `pointerType === 'mouse'`). This prevents two highlighted items (one keyboard, one mouse) appearing at once. Touch never moves focus on hover.

---

## 4. Select on phones: use a bottom sheet, not a dropdown

A 40 px dropdown under a fingertip is the worst control on mobile:
- The finger hides it.
- The keyboard may cover it.
- Its rows are below the 48 px target size.

`WSelect` therefore switches presentation by **window size class**:

| Window | Presentation | Row height |
|---|---|---|
| compact (< 600 px) | `WDialog` bottom sheet (drag-to-dismiss, focus trap, scroll lock) with a focusable `role="listbox"` | 56 px |
| medium and up | Anchored popover, `matchWidth` | 48 px touch / 40 px `(pointer: fine)` |

The keyboard model is identical in both. Multiple selection keeps the sheet open and adds a **Done** button.
Hidden `<input type="hidden" name=…>` elements keep native `<form>` submission and `FormData` working.

---

## 5. Snackbars: queues and live regions

### 5.1 Queue rules (`createToastQueue`, framework-free)

| Rule | Reason |
|---|---|
| **One visible at a time**, FIFO. | Stacked toasts cover content and screen readers drop overlapping announcements. |
| Duration 4 s; **7 s with an action**. | The user must read *and* decide. `duration: 0` means persistent (and closable by default). |
| **Pause** on hover, focus, touch and when the tab is hidden; resume with the **remaining** time. Pauses nest (counter). | WCAG 2.2.1 Timing Adjustable. Nesting avoids hover-leave resuming while focus is still inside. |
| **De-duplicate** identical messages and restart the visible one's clock. | A save retried 5 times must not produce 5 snackbars. |
| `urgent` replaces the current message (`onDismiss('replaced')`). | Errors should not wait behind "Copied!". |
| `maxQueue` (10) drops the oldest. | Bounded memory under event storms. |
| Every dismissal reports a reason: `timeout / action / close / swipe / replaced / programmatic`. | Analytics, and "undo" flows that commit on timeout but not on action. |

### 5.2 Live regions must exist *before* their content

Screen readers observe live regions that are already in the DOM. A region created together with
its text is often **not announced**. `WSnackbarHost` therefore renders two permanent regions and
inserts messages into them:

- `role="status"` + `aria-live="polite"` for normal messages
- `role="alert"` + `aria-live="assertive"` for `politeness: 'assertive'` (errors)

Both have `aria-atomic="true"` so the whole message is read, not just the changed part. A snackbar **never moves focus**; its action is reachable with Tab.

### 5.3 Where `useSnackbar()` gets its queue

The host is usually a *sibling* of the code that calls `useSnackbar()`, not an ancestor, so
`provide` on the host cannot reach it. The default is therefore an app-wide singleton queue
(`getGlobalSnackbarQueue()`). For isolated queues (micro-frontends, tests), `provide(SNACKBAR_KEY, queue)` at the app root and pass `:queue` to the host.

---

## 6. Theme scope for teleported surfaces

`WThemeProvider` sets theme attributes and colour variables on **its own element**. A dialog,
menu, tooltip or snackbar teleported to `<body>` leaves that subtree, so it would render in the
page's default theme, e.g. a light menu inside a dark section.

Fix (`useThemeScope()`):
1. The provider also puts `seeds` into the injected config. Vue's provide/inject follows the **component** tree, which teleport does not break.
2. Every teleported surface binds `scope.attrs` (`data-wk-theme`, `data-wk-motion`, `data-wk-reduced-motion`) and `scope.style` (generated colour variables) on its root.

There's a test for it: a dialog inside `<WThemeProvider theme="dark" :seeds>` gets `data-wk-theme="dark"` and its own `--wk-color-primary`.

---

## 7. Gesture physics (`dom/gesture.ts`)

All drag-to-dismiss surfaces share the same constants, so they **feel identical**:

| Constant | Value | Meaning |
|---|---|---|
| `DRAG_START_THRESHOLD` | 4 px | Movement before a press becomes a drag (taps stay taps). |
| `DISMISS_DISTANCE_RATIO` | 0.3 (snackbar: 0.35) | Fraction of the surface size that dismisses on release. |
| `DISMISS_VELOCITY` | 0.6 px/ms | A flick faster than this dismisses regardless of distance. |

- **Velocity uses only the last 100 ms of samples** (`createVelocityTracker`). Averaging the whole drag makes "slow drag, then flick" look slow, and "flick, then stop" look fast; both feel wrong.
- `shouldDismiss` requires distance and velocity to point **the same way**, so a flick *back* never dismisses. A minimum distance (8 px) stops a tiny twitch with high velocity from counting.
- `rubberBand(overshoot) = sign · √|overshoot| · 2`: iOS-style resistance past a limit (e.g. dragging a sheet upward).
- Snackbar swipe: the surface fades as it travels (`opacity = 1 − |x| / width`, min 0.2), so the outcome is visible **before** release. After dismissal it exits in the swipe direction (`--_exit-x = ±110%`). Vertical movement past 4 px cancels the swipe, so the page can still scroll (`touch-action: pan-y`).

---

## 8. M3 Expressive wavy progress (`shapes/wave.ts`)

| Variant | Technique | Cost |
|---|---|---|
| **Linear** | The indicator is a solid block masked with a tiled SVG sine (`wavyLineTile`). The wave *travels* by animating `mask-position-x` by one wavelength. | Compositor-friendly, no per-frame JS, any width. Stretching an SVG path in a viewBox would distort the wave. |
| **Circular** | `wavyCirclePath(cx, cy, r, amplitude, waves)`: polyline with `r(θ) = r + a·sin(nθ)`, starting at 12 o'clock and running clockwise. Filled with `pathLength="1"` + `stroke-dasharray`. | 12 segments per wave is smooth at indicator sizes. |

Other details:
- Amplitude scales with thickness (`max(1.5, 0.75·t)`).
- Wavelength is `max(24, 10·t)` px.
- The ring's wave count is chosen so one wave is about 14 px of circumference.

Accessibility details from the M3 2024 update:
- A **gap** between indicator and track.
- A **stop dot** at the end of a determinate linear track, so the end is visible without relying on colour contrast.
- Indeterminate omits `aria-valuenow`.

Reduced motion: the wave stops travelling, and the indeterminate sweep becomes a slow opacity pulse. It is still clearly "busy", but nothing moves across the screen.

---

## 9. Small components, big details

| Component | Detail | Why |
|---|---|---|
| **Chip (filter)** | The check-mark slot animates `inline-size` 0 → 18 px with a spatial spring. | The label **slides** over and neighbours glide, instead of jumping by 26 px. |
| **Chip (input)** | Backspace/Delete on the focused chip removes it; the × is `tabindex="-1"` (one tab stop per chip). | Matches text-editing muscle memory (Gmail recipients). |
| **Chip** | 32 px visual, 48 px hit area via `::after { inset: -8px 0 }`. | Dense look, touch-safe. |
| **ChipGroup** | `layout="auto"`: one swipeable line with `scroll-snap` + edge fade masks on compact windows, wrapping elsewhere. | The mobile convention everyone knows; wrapping on desktop avoids hidden options. |
| **Badge** | Count changes re-key the text so it **pops**; logical inset/translate for RTL; `label` → visually-hidden sentence, and the visual badge is `aria-hidden` only when a label exists. | A bare "3" is meaningless out of context, but hiding it without an alternative would lose the information. |
| **Avatar** | Image fades in **after** `load`. On `error`, falls back to initials, then a generic icon. | No half-painted photos on slow networks, and no broken-image icons. |
| **Avatar** | Hue = `FNV-1a(name) % 360`; background `oklch(0.88 0.07 h)` / text `oklch(0.32 0.09 h)` (dark: `0.38` / `0.92`). | Fixed OKLCH lightness gives **equal contrast for every generated hue**. Doing this in HSL would make yellow avatars unreadable. |
| **Radio** | The dot scales in with a spatial spring and squeezes to 0.6 while pressed. | Press feedback before release. |

---

## 10. Checklist for any new overlay or composite widget

- [ ] Positioning via `computePosition` / `useFloating` (flip, shift, max size, transform-origin from the anchor).
- [ ] Teleported root binds `useThemeScope()`.
- [ ] Dismissal via `onDismiss` (pointer-down capture, Escape layer stack); focus restore only for keyboard and selection closes.
- [ ] Focus model chosen deliberately (native / roving / activedescendant) and documented in the component header.
- [ ] Disabled items skipped; typeahead; Home/End; RTL for horizontal lists.
- [ ] 48 px rows on touch screens; denser rows only under `(pointer: fine)`.
- [ ] Phone presentation considered (sheet instead of a tiny dropdown?).
- [ ] Enter animation from the anchor with a fast spatial spring; faster accelerate-exit; reduced motion removes transforms but keeps opacity.
- [ ] Tests: ARIA wiring, keyboard path, outside dismiss, focus restore, compact layout.
