# UI/UX Principles: the rules every WaveKit component follows

These principles combine the research (M3, Ant Design values, Animate.css etiquette, Motion's gesture semantics), established HCI laws and WCAG 2.2. Each rule says **why** it exists and **how WaveKit implements it**.

## 1. Foundational laws
| Law | Statement | WaveKit application |
|---|---|---|
| **Fitts's law** | Time to hit a target grows with distance and shrinks with size | 48 px minimum hit areas (`--wk-target-min`), even for `xs` buttons (an invisible `::after` extends the target); whole-card targets; bottom sheets on phones |
| **Hick's law** | Decision time grows with the number of choices | Few variants per component, clear defaults (`filled`, `md`, `primary`) |
| **Doherty threshold** | Responses within 400 ms keep users in flow | Feedback starts **on pointer-down** (press scale, ripple), not on click; spring settle times are 270–650 ms |
| **Jakob's law** | Users expect your UI to work like others they know | Platform conventions: switch drag (iOS/Android), sheet grabber, Esc closes, Enter/Space activates |
| **Aesthetic–usability effect** | Beautiful UIs are perceived as easier to use | Motion polish, glass and shape morph are not decoration; they build trust |
| **Peak–end rule** | People judge experiences by their peak and their end | Delight in key moments (toggle, open/close, success); smooth, quick exits |
| **Gestalt (proximity, common region)** | Grouping is perceived from space and containers | Cards, containers and surface tones (`surface-container-*`) |

## 2. Ant Design's four values as a review checklist
1. **Certainty**: is the behaviour predictable and consistent with other components?
2. **Meaningfulness**: does every animation and element serve the user's goal?
3. **Growth**: can users discover advanced interactions (drag, swipe) without needing them?
4. **Naturalness**: does it match physical intuition (springs, momentum, rubber-banding)?

## 3. Feedback and state
- **Every interaction gets immediate feedback.** States are hover (8 %), focus (10 %), pressed (10 %) and dragged (16 %), drawn as overlay opacities (`--wk-state-*`), as in current M3 (pressed was 12 % in Material 2). Press motion (shape morph, squish) keeps pressed distinguishable from focus.
- **Hover only exists where hover exists.** It is gated by `@media (hover: hover)`, so touch devices never get "sticky hover".
- **Pressed state is physical.** Buttons scale down slightly and their corners morph (round → squarer), using a fast spatial spring.
- **Disabled ≠ invisible.** `aria-disabled` keeps controls focusable and discoverable, and clicks are swallowed.
- **Loading keeps layout.** Button width is preserved, the spinner is centred, and `aria-busy` plus text is announced.
- **Errors are kind and clear.** The message appears below the field in an `aria-live` region, `aria-invalid` is set, and the field gives a short shake (removed under reduced motion).

## 4. Motion principles (details in [motion-system.md](./motion-system.md))
1. **Motion must explain**: where something came from, where it went, and what changed.
2. **Spatial continuity**: dialogs grow from the tap point; tab panels slide in from the direction you navigated.
3. **Fast in, faster out**: entrances use springs; exits are shorter and accelerate away.
4. **Interruptible**: springs and CSS transitions retarget mid-flight with no jumps.
5. **Reduced motion means degrade, not delete**: movement becomes a cross-fade, and purely decorative motion (attention seekers) is removed.

## 5. Accessibility (WCAG 2.2 AA as the floor)
| Requirement | WaveKit |
|---|---|
| 1.4.3 Contrast (4.5:1 text) | Colour roles are generated and **unit-tested** for AA |
| 1.4.11 Non-text contrast (3:1) | Outlines and focus rings use `outline`/`primary` roles |
| 1.4.13 Content on hover/focus | Tooltip: dismissible (Esc), hoverable, persistent |
| 2.1.1 Keyboard | Everything operable by keyboard; roving tabindex in tabs; slider keys |
| 2.4.7 / 2.4.11 Focus visible / not obscured | `:focus-visible` rings with offset; focus restored after dialogs |
| 2.5.5 / 2.5.8 Target size | 48 px targets (beyond the AA minimum of 24 px) |
| 2.5.7 Dragging movements | Every drag has a single-pointer alternative (tap the switch, tap the slider track, close button on sheets) |
| 2.3.3 Animation from interactions | `prefers-reduced-motion` plus a per-app policy (`reducedMotion: 'user' | 'always' | 'never'`) |
| 4.1.2 Name, role, value | Native elements first (`<button>`, `<input type=checkbox>`); ARIA patterns for switch, tabs, slider, dialog and tooltip |

## 6. Forms and mobile ergonomics
- Input font size is **at least 16 px**, so iOS Safari does not zoom on focus.
- `inputmode`, `autocomplete` and `enterkeyhint` are forwarded so the right keyboard appears.
- Labels are always visible: a floating label, never placeholder-only.
- A password reveal toggle uses `aria-pressed`.
- Counters and helper text are linked through `aria-describedby`.

## 7. Layout and responsiveness
- M3 window size classes (`useWindowSizeClass`) drive **adaptive components**, not just CSS. Example: dialog → bottom sheet on compact windows.
- Logical properties (`inline-size`, `margin-inline-start`) make RTL work by default; arrow-key and swipe directions flip in RTL.
- `aspect-ratio` reserves media space, so there is no CLS.
- Safe areas are respected (`env(safe-area-inset-bottom)` in sheets).

## 8. Performance as UX
- Animate only `transform` and `opacity` where possible (compositor).
- Springs are compiled to CSS `linear()`, so there is no JS per frame. JS springs are used only for direct manipulation (tilt).
- `will-change` is applied only while needed.
- Glass maps rebuild only on resize, debounced.
