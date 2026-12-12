# Component review: menus, glass and the field matrix (December 2026)

A review of all existing components before the next set was built. The brief: props, slots and emits
for every component; LTR and RTL; touch, mouse and keyboard; the hover, focus, active, disabled,
read-only and loading states; and a close look at how menus open and close.

The menu work used a per-frame probe in Chrome. It records the surface's rect, opacity, transform,
glass clip, pointer-events and the focused element on every animation frame, from the press to the
end of the close. Snapshots would have missed most of the bugs below: they live in the first 50 ms of
an open or in what a *second* event does.

## Menus: what was wrong

| Area | Finding | Fix |
| --- | --- | --- |
| **Glass menu: a tap chose the first item** | On touch, the browser's compatibility `click` is hit-tested where the finger lifted. The glass menu opens *over* its button, so that click landed on the first row. A plain tap on the button opened the menu and immediately chose "Edit". Mouse clicks and press-and-slide were fine, so only a touch probe showed it. The existing test fired the click on the button, which is not where a browser sends it. | The press that opens the menu arms a one-shot guard on item clicks (1 s). A real tap on an item starts with its own `pointerdown` on the list, which disarms the guard, so the next tap works as usual. Tested with a click routed to the item, as in a browser. |
| **Glass menu: 150–330 ms before the first frame** | WGlass builds its refraction maps in `onMounted` and encodes them with `canvas.toDataURL()`. On a GPU-backed canvas, `toDataURL` waits for the GPU to finish all queued work. With glass on screen that took **555–1050 ms** per open in Chrome (the profile showed `toDataURL` as 90 % of the press). Encoding itself costs 1 ms. The same stall hit every WGlass mount and resize: lenses, glass buttons, alerts and the glass field. | `getContext('2d', { willReadFrequently: true })` gives a CPU canvas, which is only filled and encoded. The first frame now comes **43–49 ms** after the press, against about 90 ms for a plain menu. The morph also finishes in about 250 ms instead of still being 3 px short at 527 ms, so the "slow spring" was the same stall, not the tuning. |
| **Glass morph: a jump on the first frame** | The morph read the button's `getBoundingClientRect()` and corner radius while WButton was still `[data-pressed]`: `scale(0.96)` and the squarer pressed radius (12 px instead of the 20 px capsule). The clip started at `round 12`, insets off by 1–2 px, then jumped to the capsule on the next frame. | The hidden source button gets `data-wk-morph-source`. `button.css` keeps it at its resting shape (`transform: none`, resting radius). Because `hideAnchor()` sets an inline `transition: opacity …`, the shape snaps back without animating. The morph also measures the anchor with core's new `layoutRect()`, its untransformed box around the drawn centre, so an activator with its own press scale is safe too. |
| **Popover placement under a press** | `useFloating` placed surfaces against the anchor's drawn rect. A menu opened mid-press sat 1–2 px off, and a covering (glass) surface no longer lined up with its button. | `useFloating` uses `layoutRect()` for the anchor. A scale on an anchor is visual feedback; a translate moves the centre and is still followed. SVG anchors fall back to the drawn rect. |
| **Tab out of a menu skipped the page** | Tab closed the menu but left the browser's default move to run from the menu itself. The menu is teleported to the end of `<body>`, so focus skipped everything after the button and left the document. Shift+Tab did the same backwards. | Following the APG menu-button pattern: within the keydown, focus moves to the root activator, the default action is kept, and the browser continues from there in either direction. Submenus pass the Tab up the chain synchronously (`tab-out`, internal). Checked in Chrome with buttons before and after the menu, in LTR and RTL, from a submenu and from the glass menu. |
| **WFabMenu: a second tap chose again** | While the actions fold back (300 ms, kept visible by a delayed `visibility`), they still took clicks. The global "leaving surfaces take no clicks" rule only covers `<Transition>` leave classes. | `.wk-fab-menu__list[hidden] .wk-fab-menu__item { pointer-events: none }`, and `choose()` ignores clicks while closed. The other delayed-visibility surfaces (expansion panel content, standard side sheet) hold content rather than choices, so they are unchanged. |
| **WMenu API** | No `opened`/`closed` (WPopover and WDialog have them) and no `teleport`. | `opened` fires after focus is in the menu; `closed` fires after the leave motion, once it has left the DOM. `teleport` takes a selector or `false`. Submenus use the same target, but go to `body` when the root renders in place: inside a glass parent they would be clipped by the morph's `clip-path`. |
| **Morph `pointer-events`** | `leave()` sets `pointer-events: none` and nothing reset it. The surface is `v-if`, so a reopen gets a fresh element and this never showed. | `enter()` clears it, in case the morph is ever used with `v-show`. |
| **Picker focus on close** | Escape in WDatePicker returned focus to the field. WTimePicker returned it to its clock button, only because its popover anchor (a wrapper) can't take focus and WPopover fell back to the opener. Two neighbouring tests asserted opposite behaviours. | One rule for both: **closing gives focus back to what opened the panel**. That is the field after Alt+↓ or typing, and the toggle after pressing it (the APG date-picker dialog). The field is the fallback, for example when Safari does not focus a clicked button. This covers Escape, picking and OK/Cancel, in popover and sheet modes. |

### Verified in Chrome and left as is

- **Plain menu:** opens in about 90 ms from `scale(0.94, 0.8)` with a small overshoot, origin at the
  button's centre, 4 px below it. In RTL the end edges line up. Escape, select and toggle return focus
  to the button; an outside press does not. `pointer-events: none` applies from the first frame of the
  leave (the `interaction.css` rule).
- **Submenus:** hover opens one after the intent delay, beside the item (mirrored in RTL). A diagonal
  move to the submenu across a sibling row keeps it open (grace period). Moving onto it focuses its
  first row.
- **WSelect, WCombobox, WSplitButton, date/time pickers:** they open below their field or button,
  mirrored in RTL, and close on select and Escape with focus restored. On touch, the bottom-sheet
  select and pickers behave the same. WSelect keeps focus on its field, so its default Tab is
  already right. WTimePicker's panel switches to landscape (307 → 548 px) on its first frame, while
  still at opacity 0, so nothing visibly jumps.
- **WTooltip:** with the mouse it shows after the delay and hides on leave. Keyboard focus shows it
  at once and Escape hides it. A touch tap does not show it; a long press does, and it hides about
  1.5 s after the finger lifts. The enter classes stay for 483 ms because of the spring's tail, which
  is expected. It needs no `teleport` or `opened`: the z-index tokens put popovers (1500) and
  tooltips (1700) above modals (1400), and nothing uses the top layer.

## Fields: the matrix

`test/components/field-matrix.test.ts` runs the same contract over 23 fields with `describe.each`.
Each field must:

- accept the shared props;
- leave nothing tabbable when disabled;
- put `class`/`style` on the root;
- show `error` and mark the control invalid;
- emit **one** `blur` when focus leaves the whole control;
- not change its value when `readonly`;
- expose `focus()`.

Fixed along the way:

- **WRating** gained `error` (`aria-invalid`, `wk-rating--error` colour), `blur` and `focus()`.
- **`focus()`** is exposed on WSwitch, WGlassSwitch, WSlider, WGlassSlider, WRangeSlider,
  WRadioGroup, WChipGroup and WButtonGroup, through the shared `useExposedFocus()`. That uses the new
  `focusInto(el)`, which tries the checked radio, then the roving `tabindex=0` item, then the first
  focusable element. `useForm.focusInvalid()` uses the same helper. WSearch's `focus()` falls back to
  its bar button when the input is not rendered.
- **WDatePicker and WTimePicker** emit one `blur`: on a root `focusout` that leaves the field and
  its teleported panel, and from `close(false)` after an outside dismissal.

Documented exemptions (each one is a deliberate design, not a gap):

- WChipGroup, WButtonGroup and WRating show an error as `aria-invalid` only. M3 gives them no
  supporting-text area; put the message next to them.
- A disabled WButton stays focusable through `aria-disabled`, on purpose.
- WDateRangePicker submits `startName`/`endName`, and WGlassSlider passes `name` as an attribute.
- WSearch has no `error`, and a read-only WRating renders `role="img"`.

## RTL and states

- **RTL mirror audit (all 367 stories):** each element's LTR left gap is compared with its RTL right
  gap. No story overflows horizontally in either direction. The remaining 61 flagged stories were
  checked by hand:
  - content that reads LTR on purpose: numbers, OTP, keyboard shortcuts, the hh:mm scroll-field row;
  - inline `<code>`/`<strong>` in story captions (word order differs);
  - live values captured at different moments (the progress gallery);
  - the Storybook wrapper (`dir` sits on `.sb-wk-root`, not `<html>`).

  None was a component bug.
- **State audit:** every interactive element is captured at rest, hovered (real mouse), focus-visible
  and pressed. Enabled controls must change in each state, disabled ones must not, and nothing may
  stay changed after the pointer leaves.

## Tests added

- **WMenu:**
  - a tap's compatibility click on the item covering the button chooses nothing, but a real tap on an
    item still does;
  - a pressed (scaled) button still starts the morph from, and places the surface over, its resting
    box;
  - the morph-source marker is set and cleared;
  - Tab hands focus to the trigger inside the keydown without preventing the default (root and
    submenu);
  - `opened`/`closed` with a real `<Transition>`;
  - `teleport` to a selector and in place.
- **WGlass:** maps are drawn on a `willReadFrequently` canvas.
- **WFabMenu:** a click on an action that is folding back does not choose it again.
- **WDatePicker:** Escape returns focus to the toggle or the field, whichever opened it, and to the
  field when the clicked button took no focus.
- **Core:** `layoutRect` undoes a scale about the centre, and falls back to the drawn rect without
  layout sizes.

## Verification

- Full suite: 3557 tests in 139 files (3386 before this review). Contracts and story audit:
  1112/1112. Repo guards, vue-tsc and core tsc are clean.
- Chrome, per-frame probes:
  - **WMenu:** plain, glass, submenus and edge-aware; LTR and RTL; mouse, touch tap, press-and-hold,
    slide, keyboard; Tab and Shift+Tab with controls before and after.
  - **The rest:** WSelect, WCombobox, WSplitButton, WFabMenu, WTooltip, WDatePicker and WTimePicker.
- RTL mirror audit over all 367 stories, and a state audit over the disabled, read-only, loading
  and error stories.
