# Glass states review: press, drag, keyboard after pointer (December 2026)

A review of every component that can take Liquid Glass, state by state: rest, hover, focus
(keyboard), pressed, after release, disabled, loading, error, and drag/drop where the control has
one. Each state was captured in Chrome (light, dark, RTL; hover with a fine pointer) and compared
with the standard look. Every behaviour fix has a test that fails without it. React received the
same slider (§1, §2) and field-action (§3) fixes; it has no glass menu.

## 1. Focus moved by script from a pointer handler

A control that moves focus to its thumb on `pointerdown` (sliders: a press on the track focuses the
thumb) hit two browser rules at once:

- `el.focus()` from script is `:focus-visible` in Chrome, so the keyboard ring and the slider's
  value bubble showed after every mouse drag.
- The compatibility `mousedown` that follows an uncancelled `pointerdown` moves focus to whatever
  was pressed. For a press on the track that is not focusable, so focus fell to `<body>` and the
  arrow keys did nothing.

**Pattern:** `focusFromPointer(el)` (`utils/focus.ts`) focuses with
`{ preventScroll: true, focusVisible: false }`, and the handler calls `e.preventDefault()` on the
`pointerdown` (after its own guards: a disabled control must keep the browser default). Used by
WSlider and WRangeSlider.

## 2. Keys after a pointer press

Focus that came from a pointer is not `:focus-visible`, and Chrome keeps it that way when arrow keys
follow. A user who clicks a slider and then uses the keys got no ring and no value bubble. WSlider
and WRangeSlider now track keyboard driving themselves (the approach of React Aria's
`data-focus-visible`): a handled key sets `wk-slider__thumb--keyboard` on that thumb; a pointer
press or blur clears it; an unhandled key does not set it. The CSS joins the class to the
`:focus-visible` rules with `:is(:focus-visible, .wk-slider__thumb--keyboard)`, which keeps the
specificity.

## 3. Actions inside a field keep the input's focus

Pressing a field's Clear or password-reveal button moved focus to the button: the field lost its
focused look for a moment, `blur` fired (validate-on-blur ran), the caret was lost, and on touch
the soft keyboard closed. Native reveal buttons keep focus in the input. WTextField's actions now
cancel `pointerdown` (the same as WCombobox's clear button), which covers touch too: there the
compatibility `mousedown` is what moves focus. The reveal button is `disabled` with its field;
`.wk-field__action` hover and press exclude `:disabled`.

## 4. Glass menu: a press that starts on a row

Press-and-slide worked from the menu button only. A press on a row followed by a slide left the
pressed layer on the first row (the browser keeps `:active` there until release), did not move the
highlight, and the release chose nothing (the click goes to the common ancestor). Now a press on a
row slides the same way once past the drag slop: the highlight follows, the first row's pressed
layer hides (`.wk-menu--sliding`), and the release chooses the row under the pointer. A still press
is left to the row's own click, so nothing is chosen twice. Releasing on a submenu row opens it (or
keeps it open); releasing on a row of the open submenu chooses that row.

## 5. Appearance fixes

| Component | State | Was | Now |
|---|---|---|---|
| WButton glass, filled | disabled | the on-colour (white, or dark blue in dark mode) on untinted glass: invisible | on-surface at 38 % (white on dark glass) |
| WButton glass, filled | loading | tint dropped (loading uses `aria-disabled`) | tint kept, as a standard filled button keeps its colour |
| WSwitch glass, outset | on | the only glass knob that turned primary | white knob over a primary track, like inset |

The new stories `components-button--glass-states` and the extra rows of `components-switch--glass`
(error, loading, indeterminate, outset square) and `components-slider--glass` (disabled, error) keep
these states visible.

## 6. Checked and correct

- Glass tabs: drag the lens across tabs (lifted, magnified labels), drop selects the tab and moves
  focus without the ring.
- WSwitch glass drag: release inside and outside the control commits the dragged side; dragging
  away and back leaves it unchanged; a tap toggles. Focus stays on the switch without a ring.
- WSelect in site-wide glass: after a press its listbox opens and the trigger keeps the field's
  focused outline (a select keeps focus while open), not a stuck press.
- WDialog glass: mouse open has no ring, keyboard open has one, Escape returns focus to the
  trigger. WGlassAlert: Cancel preferred, destructive label red, mirrored in RTL.
- WToolbar, WSearch, WCard glass mirror correctly in RTL.
- Dark glass slider: the inactive track is a visible translucent white.

## 7. Not changed

- The deprecated `WGlassToolbar`, `WGlassSwitch`, `WGlassSlider` and `WGlassField` keep their old
  implementations until removal (the twin slider's inactive track is faint on dark content). Their
  stories now say so and point to the standard components.
- Storybook: URL `args=glass:dark` is dropped for an inline-radio of mixed types; set it from the
  Controls panel.

## 8. Storybook

- In the story view, the canvas around a centred story follows its colour mode
  (`preview.css`), so dark stories and modal scrims are judged on a dark page, not on white.
- The draggable lens demo is clamped to its backdrop (it could be dragged off-screen and lost),
  shows a grabbing cursor while dragging, ends the drag on `lostpointercapture`, and moves with the
  arrow keys.
