# Multi-device Input: mouse, touch, pen, keyboard · phone → desktop

> WaveKit's rule: **every interaction works with every input**, and each input gets the behaviour that feels native to it.

## 1. Pointer Events everywhere
WaveKit never listens to `mouse*` or `touch*` separately. It uses **Pointer Events** (`pointerdown/move/up/cancel`), which unify mouse, touch and pen, and branches on `e.pointerType` only where behaviour must differ.

| API | Why |
|---|---|
| `setPointerCapture(id)` | Keep receiving moves when the finger leaves the element (switch drag, slider, sheet) |
| `pointercancel` | The browser took over (scroll or zoom), so abort and **never** treat it as a click |
| `lostpointercapture` | Safety net to end drags |
| `touch-action` | Tells the browser which gestures stay native: `pan-y` on sliders and tab panels (vertical scroll still works), `none` on sheet grabbers |

## 2. Capability media queries
| Query | Meaning | Use |
|---|---|---|
| `(hover: hover)` | Primary input can hover | All hover styles are inside this query, so phones never get **sticky hover** |
| `(pointer: coarse)` | Primary input is imprecise (finger) | Larger spacing where needed |
| `(any-hover: hover)` | *Some* input can hover (an iPad with a trackpad) | Tooltips still show on hover for mouse pointers through `pointerType` checks |
| `prefers-reduced-motion` | User preference | See motion-system.md §7 |

`usePointerModality()` tracks the *last used* input (`mouse | touch | pen | keyboard`). It is useful because devices are hybrid: a laptop with a touchscreen, or a tablet with a keyboard.

## 3. Behaviour matrix (implemented)
| Component | Mouse | Touch | Pen | Keyboard |
|---|---|---|---|---|
| Button | Hover layer, press squish, ripple at the cursor | Press squish, ripple at the finger (delayed about 70 ms so scrolling doesn't flash) | Like mouse | Enter/Space, centred ripple, focus ring |
| Switch | Click; drag the thumb | Tap or **drag**; haptic tick (`navigator.vibrate`) | Drag | Space/Enter |
| Slider | Click track to jump, drag | Same; page still scrolls vertically (`pan-y`); value bubble *above* the finger | Same | Arrows, PageUp/PageDown, Home/End (RTL-aware) |
| Tabs | Click | Tap; **swipe the panel** to change tab | Click | Arrows, Home/End; manual activation mode |
| Tooltip | Hover after a delay | **Long-press** (500 ms), auto-hide 1.5 s after release; context menu suppressed | Hover | Shown on `:focus-visible`; Esc dismisses |
| Dialog | Centred, grows from the click point | **Bottom sheet** on compact windows: drag or flick down to dismiss | Same | Focus trap, Esc, focus restore |
| Card tilt | 3D tilt and glare follow the cursor | **Off** (tilting under a finger feels broken) | On | – |
| Ripple directive | From the cursor | From the finger (delayed, cancelable) | From the pen | Centred on Enter/Space |

## 4. Gesture thresholds (tuned values)
| Gesture | Threshold | Rationale |
|---|---|---|
| Drag start (sheet, switch) | 4 px of movement | Below this it is a tap; avoids accidental drags |
| Swipe (tabs) | ≥ 48 px horizontal, horizontal > 1.5 × vertical, < 600 ms | Distinguishes a swipe from scrolling and slow drags |
| Sheet dismiss | Drag > 30 % of the sheet height **or** velocity > 0.6 px/ms | Honour both deliberate drags and quick flicks |
| Long-press (tooltip) | 500 ms | Platform convention |
| Ripple touch delay | About 70 ms | Lets `pointercancel` from a scroll arrive first |

## 5. Touch-target sizing
- Minimum **48 × 48 px** (`--wk-target-min`); WCAG 2.5.8 requires only 24 px, and M3 and Apple guidance use 48 and 44.
- Small visuals keep a large target with an invisible `::after` that extends the hit area (button `xs`/`sm`, switch, slider thumb).
- Inline spacing between targets is at least 8 px.

## 6. Screen size: adaptive, not just responsive
`useWindowSizeClass()` maps media queries to M3 classes without resize listeners or layout reads:

| Class | Width | Typical device | Example adaptation |
|---|---|---|---|
| compact | < 600 | Phone portrait | Dialog → bottom sheet |
| medium | 600–839 | Foldable, small tablet | Centred dialog |
| expanded | 840–1199 | Tablet landscape, small laptop | – |
| large | 1200–1599 | Desktop | – |
| xlarge | ≥ 1600 | Large desktop | – |

Storybook ships viewports for phone (390×844), foldable (673×841), tablet (820×1180 and 1180×820) and laptop (1440×900).

## 7. Mobile-specific details
- **No iOS zoom on focus:** inputs use at least 16 px text.
- **Safe areas:** sheets pad with `env(safe-area-inset-bottom)`.
- **`dvh` units** for dialog height (the mobile URL bar changes `vh`).
- **`overscroll-behavior: contain`** in dialog bodies, so scrolling doesn't chain to the page.
- **`-webkit-tap-highlight-color: transparent`**, because WaveKit draws its own feedback.
- **Haptics:** `navigator.vibrate(4–10 ms)` on toggles and slider steps for touch only, where supported.
- **Scroll lock without layout shift:** `<html>` overflow is hidden and the scrollbar width is compensated with padding.

## 8. Testing input in jsdom
`test/setup.ts` polyfills `PointerEvent` (with `pointerType`), pointer capture, `matchMedia` (controllable via `window.__setMedia`) and `ResizeObserver`. Tests dispatch real `PointerEvent`s with `pointerType: 'touch' | 'mouse'` to verify branches. For example, a swipe test checks that touch swipes change tabs but mouse drags don't.
