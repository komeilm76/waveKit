# Motion engine and effects (v0.3)

> How WaveKit animates **from JavaScript**: declarative poses, interruptible springs, gestures, presence and exits, staggering, shared-element (FLIP) transitions, scroll-driven effects, number flow, text reveal, and the Liquid Glass controls.
> Companion to [Motion system](./motion-system.md), which covers the spring tokens, CSS `linear()` encoding and the keyframe library. Read that first.

_Last updated: 2026-12-06 · Sources studied: Motion (motion.dev), GSAP (Flip, ScrollTrigger, SplitText), Anime.js (stagger grids, Layout API), M3 Expressive motion, kube.io Liquid Glass. See [`sources/`](./sources)._

---

## 1. Design goals

| Goal | What it means in practice | How WaveKit meets it |
|---|---|---|
| **Feels physical** | Motion has momentum. Interrupting it never "jumps". | Springs, with velocity carried across interruptions (§3.3) |
| **Cheap** | 60/120 fps on mid-range phones | WAAPI on the compositor; only `transform`, `opacity` and `filter`; no per-frame JS for springs |
| **Same curve everywhere** | CSS transitions, keyframes and JS animations share one feel | Every engine path consumes the same spring tokens, encoded as `linear()` |
| **Accessible** | Reduced motion still communicates; nothing depends on motion | Spatial changes become instant and fades stay (§9) |
| **Touch-correct** | No sticky hover on phones; press works with the keyboard | `trackInteraction` (§4) |
| **Framework-neutral** | React and Angular adapters reuse it | Everything lives in `@wavekit/core/motion` + `dom`; Vue is a thin layer |

No runtime dependency was added. A library like Motion is ~18 kB gzip for the equivalent features; the WaveKit engine is a few kB because it delegates interpolation to the browser (WAAPI) and only computes the spring *curve*.

---

## 2. Architecture

```
@wavekit/core/motion
  easing.ts        cubicBezier(), parseEasing(): token names | keywords | cubic-bezier() → JS function
  spring.ts        analytic spring, springToCss() → linear(), SpringSimulation (v0.1)
  pose.ts          Pose type, transformString(), poseToStyle(), mixPose(), poseDefaults, weights
  controller.ts    MotionController: one element, animate/set/stop, interruption with velocity
  binding.ts       createMotionBinding(): state stack (base < inView < hover < focus < press) + exit
  stagger.ts       staggerDelays(): linear, from centre/edge, 2-D grid (euclidean), capped total
  flip.ts          measureBox(), flipKeyframes() (radius counter-scaling), flip()
  shared-layout.ts registerSharedLayout(): layoutId stacks, snapshot for route changes
  scroll.ts        viewProgress(), scrollProgressOf(), feature detection, withViewTransition()
  text.ts          graphemes(), splitText(): word/char tokens with global indices
  number.ts        numberParts(), digitGlyphs(): Intl-aware digits keyed by place value
@wavekit/core/dom
  interaction.ts   trackInteraction(): hover (no touch) / press (pointer + Enter/Space) / focus-visible

@wavekit/vue
  WMotion, WPresence, v-motion, v-reveal, useInView, useScrollProgress, useMotionEnv
  WNumberFlow, WTextReveal, WStackCards, WScrollProgress
  WGlassToolbar, WGlassSwitch, WGlassSlider, WGlassMagnifier
```

A React adapter would only reimplement `WMotion`/`WPresence` as components or hooks around `createMotionBinding`; all physics, state rules and DOM handling are already in core.

---

## 3. The controller

### 3.1 Poses

A **pose** is a flat object of animatable channels:

| Group | Keys | Notes |
|---|---|---|
| Spatial (spring may overshoot) | `x y z` (px), `scale scaleX scaleY`, `rotate rotateX rotateY` (deg), `skewX skewY`, `radius` (px) | Composed into **one** `transform`. The order is fixed: translate → rotate → skew → scale |
| Effects (never overshoot) | `opacity`, `blur` (px), `brightness`, `saturate` | `filter` combines blur, brightness and saturate |

Fixed composition order matters. If `x` and `scale` were separate CSS properties written in different orders, interpolation would produce different motion paths. `transformString` always emits the same order and omits identity parts (`translate3d(10px, 0px, 0px) rotate(5deg) scale(1.1)`), and `none` when everything is identity.

### 3.2 Two animations per change

`animate(target)` starts up to **two** WAAPI animations:

1. **Spatial**: `transform` and `border-radius`, eased by the *spatial* spring (`default-spatial` unless overridden).
2. **Effects**: `opacity` and `filter`, eased by the matching *effects* spring (`default-effects`).

Why split? M3's rule is that position may bounce but opacity must not: an opacity overshoot past 1 is invisible, and one below 0 flickers. One WAAPI animation can only have one easing, so the channels are animated separately. Each easing is the spring encoded as `linear(…)`, with the duration being the spring's settle time.

On finish the target is **committed to inline style** and the animation is cancelled, so no `fill: forwards` animations pile up (a known WAAPI memory and perf trap) and later `getComputedStyle` reads are correct.

### 3.3 Interruption that keeps momentum

When a new `animate()` arrives mid-flight:

1. Sample the analytic spring at the elapsed time to get the **current pose** and **current velocity** (the derivative of the closed-form solution, so no frame history is needed).
2. Project that velocity onto the new direction. With multiple channels, the velocity is the weighted average of each channel's normalised velocity, using `poseWeights`, so a 200 px move isn't dominated by a 0.1 scale change.
3. Start the new spring from the current pose with that **initial velocity**, which `springToCss` bakes into the `linear()` curve.
4. The old animation's promise resolves `false` ("interrupted"), and the new one resolves `true` when it completes.

The result: toggling quickly reverses smoothly, like Motion's or iOS's springs. A CSS transition, by contrast, restarts from zero velocity, which feels like hitting a wall.

### 3.4 Tween mode

`{ duration, easing }` instead of a spring is used for **exits**. Exits should be quick and predictable (M3: leaving elements use *accelerate* easing and a short duration), and they don't need to be interruptible because the element is going away.

---

## 4. Interaction states: `trackInteraction`

| State | Rule | Why |
|---|---|---|
| **hover** | `pointerenter`/`pointerleave` where `pointerType !== 'touch'` | Touch fires compatibility hover events, which leave "sticky hover" on phones |
| **press** | `pointerdown` (primary button only) on the element; released on **window** `pointerup`/`pointercancel` | If the finger slides off the button, the press must still end |
| **press (keyboard)** | `keydown` Enter/Space with `e.target === el`, ignoring `repeat`; released on `keyup` | Keyboard users see the same feedback. The target check stops a text field *inside* the element from triggering it |
| **focus** | `focusin` only when `el.matches(':focus-visible')`; `focusout` clears focus **and** press | No focus "pop" on mouse click; blur mid-press must not leave the element squished |

The cleanup function removes every listener, including the window listeners.

---

## 5. Bindings: the state stack

`createMotionBinding(el, options)` turns declarative options into controller calls. The resolved target is the **merge** of the active states, from lowest to highest priority:

```
base (animate ?? initial)  <  inView  <  hover  <  focus  <  press
```

- Press beats hover, so hovering a pressed button shows the press scale.
- **Channel reset**: when a state ends, any channel it touched that no remaining state mentions returns to `poseDefaults` (`scale: 1`, `rotate: 0`, …). Without this, `hover: { rotate: 5 }` would leave the element rotated after the pointer leaves.
- Gesture changes use `fast-spatial` (snappy feedback); `animate` changes use `default-spatial`.
- `inView` uses IntersectionObserver with `amount` 0.2 and `once: true` by default. Without IO support (old browsers, SSR) it counts as visible, so content is never stuck invisible.
- `initial: false` means "start at the target", so there is no enter animation (useful for SSR hydration and for lists that should not animate on first paint).
- `exit()` tweens to the `exit` pose (200 ms, `emphasizedAccelerate`) and resolves when it is done. Without an `exit` pose it resolves immediately.

---

## 6. Presence, exits and stagger

### 6.1 Why Vue needs help

`<Transition>` hooks give you `onLeave(el, done)`, but the leaving component's setup scope is already being torn down. WaveKit solves this with an **exit registry**: `WMotion` registers `el → exit()` in a WeakMap; `WPresence` wraps `<Transition>`/`<TransitionGroup>` with `:css="false"` and, in `onLeave`, looks up the element's exit function and calls `done()` when it resolves. Elements without a registered exit leave immediately.

Lifecycle order (Vue 3): `beforeUnmount` of the child runs **before** the parent transition's `leave` hook. So `WMotion` destroys its gesture listeners in `beforeUnmount`, but the controller keeps working, and the exit animation still plays afterwards.

### 6.2 Staggering

`staggerDelays(count, options)`:

| Option | Meaning |
|---|---|
| `each` | ms between neighbours (default 40) |
| `from` | `'first' \| 'last' \| 'center' \| index`: where the wave starts |
| `grid: [cols, rows]` | 2-D ripple; the distance is **euclidean** from the origin cell, so the wave is circular, not diamond-shaped |
| `maxTotal` | cap on the total spread (default 600 ms). With 200 items, `each` shrinks so the last one still starts within 0.6 s |

`WPresence` batches enters that happen in the same tick (via a microtask), sorts them in DOM order, and assigns delays. Exits stagger at **half** the spacing, because leaving should feel faster than arriving.

---

## 7. Layout animations and shared elements

### 7.1 FLIP

*First, Last, Invert, Play.* Measure the old box, let the DOM change, measure the new box, apply the inverse transform, and animate it to identity.

Details that make it look right:

- **Origin at top-left** (`transform-origin: 0 0`) makes the maths a plain `translate(dx, dy) scale(sx, sy)`.
- **Corner-radius counter-scaling**: a 20 px radius on an element scaled by 0.25 × 0.33 would render as 5 × 6.6 px blobs. Each keyframe sets `border-radius: r/sx px / r/sy px`, so corners *look* constant (or morph smoothly from the source radius to the target radius).
- Keyframes are **sampled at 60 fps** from the spring and played with `linear` easing. The radius correction depends on the scale at every instant, so it cannot be expressed as a single eased interpolation.
- `layout` prop: WMotion FLIPs itself whenever it re-renders or `layoutDependency` changes.
- **Reorders and gaps** (`WPresence group` + `layout` children): a moved child does *not* re-render, and `:css="false"` disables `<TransitionGroup>`'s move class, so WPresence does it itself. It snapshots every `[data-wk-layout]` child in `onBeforeUpdate` and FLIPs those whose box changed in `onUpdated`. When an exit finishes, it snapshots the siblings, removes the element and FLIPs them, so the list **closes the gap** smoothly instead of jumping.
- **Chained FLIPs**: `flip()` cancels an element's running FLIP before measuring the new layout box (a transformed `getBoundingClientRect` would be wrong). The "from" box was measured while the old animation was still running, so it is the *visual* position, and rapid shuffles continue seamlessly.

### 7.2 Shared element (`layoutId`): card → dialog

1. When a `WMotion` with `layoutId="photo-a"` mounts while another element with the same id is mounted, the newcomer **FLIPs from the old element's box and radius**, and the old one is hidden with `visibility: hidden` (it keeps its layout space, so the grid doesn't reflow).
2. When the newcomer unmounts, the old element is revealed and FLIPs back **from the newcomer's box**, so the dialog visibly shrinks into its card.
3. When the source is already gone (route change: list page → detail page), a **snapshot** taken on unmount (box + radius, valid for 1 s) is used instead.

**Why not only the View Transitions API?** `document.startViewTransition` captures *screenshots* and cross-fades them. It is perfect for whole-page or route changes (WaveKit exposes `withViewTransition(cb)`, which falls back to just calling `cb`). But it is not universally supported, cannot be interrupted, and blocks interaction during the transition. FLIP animates the real, live element, so it is interruptible and works everywhere.

---

## 8. Scroll-driven effects

| Need | Native (compositor) | Fallback |
|---|---|---|
| Reveal while scrolling (`v-reveal`) | `animation-timeline: view()` with `animation-range: entry 0% cover 30%`, which **scrubs** with the scrollbar | IntersectionObserver adds `.wk-reveal--in`, and the same keyframe plays once, time-based |
| Reading progress (`WScrollProgress`) | `animation-timeline: scroll(root block)` | `useScrollProgress`, rAF-coalesced passive listener |
| Parallax (`.wk-scroll-parallax`) | `view()` timeline moving `±var(--wk-parallax)` | none (static), which is acceptable for decoration |
| Stacking cards (`WStackCards`) | `position: sticky` (pure CSS) | JS writes one `--_depth` number per card per frame |

Rules learned:

- **Feature-detect with `CSS.supports('animation-timeline: view()')`**, never by user agent. (jsdom answers `true` to every `CSS.supports` query, so tests must stub it.)
- A scroll-scrubbed animation must use `linear` easing and `fill: both`. Springs make no sense when the user controls time.
- Scroll listeners are `passive` and write in `requestAnimationFrame`, at most one layout read and one write per frame.
- `viewProgress(rect, viewport)` maps "element entering at the bottom → leaving at the top" to 0…1, the same definition as `view()`, so JS and CSS agree.

**Stacking-card maths.** Card *j* sticks at `top + j·offset`. Its "coverage" is `clamp(1 − (rectTop − stickTop) / prevHeight, 0, 1)`. A card's depth is the sum of the coverage of all cards after it, and its scale is `1 − depth·scaleStep`. Cards therefore recede progressively and continuously, with no thresholds.

---

## 9. Reduced motion

`prefers-reduced-motion: reduce` (or the `reducedMotion: 'always'` config / `data-wk-reduced-motion`) means **less movement, not no feedback** (WCAG 2.3.3, Animate.css etiquette):

- Spatial channels (move, scale, rotate) apply **instantly**.
- Effects channels **fade over 150 ms linear**, so state changes stay perceptible.
- Shared-layout FLIPs are skipped; the dialog simply appears.
- `v-reveal` and `WTextReveal`: opacity only, with no translate or blur. Parallax is disabled.
- `WNumberFlow`: digits change instantly.
- Glass thumbs don't swell.

---

## 10. Number flow

`numberParts(value, locales, options)` uses `Intl.NumberFormat#formatToParts` and gives every part a **stable key by place value**:

| Part | Key |
|---|---|
| Integer digit at 10ⁿ | `i{n}` (units `i0`, tens `i1`, …) |
| Fraction digit n | `f{n}` |
| Group separator before 10ⁿ | `g{n}` |
| Others (currency, sign, percent, literal) | type + occurrence |

So 999 → 1,000 renders `[i3, g3, i2, i1, i0]`: the old `i0..i2` elements **stay** (and roll 9→0), and only `i3` and `g3` enter. Keying by index from the left would instead make every digit change identity, so everything would re-animate.

Rolling: each digit is a vertical strip holding the locale's ten glyphs **twice** (`digitGlyphs` supports Latin, Arabic-Indic and Persian numerals). Counting up from 9 to 0 rolls *forward* into the second copy (position 10), then snaps silently back to position 0. The snap is invisible because both cells show the same glyph. The trend (`auto` from the value change, or forced up/down) chooses the direction. Non-Latin digits are mapped back to their values 0–9 when computing positions.

Accessibility: a visually hidden element holds the formatted string; the animated glyphs are `aria-hidden`. Screen readers read "$1,234.50" once instead of twenty glyphs.

---

## 11. Text reveal

`splitText(text)` returns word and space tokens. Words carry their grapheme clusters (`Intl.Segmenter`, with a code-point fallback), so 👩‍👩‍👧, "é" written as e + combining accent, and Devanagari conjuncts are never cut apart. Every unit gets a **global index** (`index` for words, `charOffset` for chars), so one CSS variable drives the stagger: `transition-delay: calc(delay + var(--i) * each)`.

- The visual copy is `aria-hidden`; a visually hidden copy is read once.
- **Total stagger is capped at 1.2 s** (`each = min(each, 1200 / units)`), so a paragraph never takes ten seconds to appear.
- The `mask` effect wraps each word in `overflow: hidden` with a little vertical padding, so descenders aren't clipped while the word rises from behind its line.
- Words are `inline-block` + `nowrap`, so line breaking still happens *between* words exactly as in the original text.

---

## 12. Liquid Glass controls

All four controls build on `WGlass` (see [Liquid Glass](./liquid-glass.md)) and on **native semantics**:

| Component | Semantics | Glass moment |
|---|---|---|
| `WGlassToolbar` | WAI-ARIA toolbar: one tab stop, roving `tabindex`, arrows (RTL-aware), Home/End, disabled items skipped, text inputs keep their caret keys; a MutationObserver keeps the tab stop valid | Capsule glass surface |
| `WGlassSwitch` | `<button role="switch" aria-checked>`; tap toggles; dragging past halfway decides on release, and the synthetic click after a drag is swallowed | The thumb swells ×1.45 and turns into clear **lip-surface** glass while pressed, so the track colour refracts through it |
| `WGlassSlider` | A transparent `<input type="range">` stretched over the control gives keyboard, touch, AT, forms and RTL for free | The thumb becomes a convex lens while dragged |
| `WGlassMagnifier` | Focusable `role="button"` with `aria-roledescription="draggable"`; drag with a pointer or move with arrows (Shift for big steps); clamped to its area; `v-model:position` | Thick convex-circle lens; content bends at the rim (Chromium) |

Lesson: **"swell on press" sells physicality more than refraction does.** The scale change is visible in every browser, while true refraction is Chromium-only. Design the interaction so the fallback still delights.

---

## 13. Styles moved to core

Component CSS now lives in `packages/core/src/styles/components/<name>.css`, and the Vue SFCs contain no `<style>` blocks. Consequences:

- React and Angular adapters will ship byte-identical CSS: same classes, same layers.
- `@wavekit/core/styles.css` contains everything, and `@wavekit/core/styles/components/<name>.css` allows à-la-carte imports.
- **Cascade order matters inside `@layer wavekit.components`.** The index is **dependency-ordered** (a component after the components it renders), reproducing what the bundler did implicitly when CSS was imported through the SFC graph. `test/styles-structure.test.ts` enforces this order, the absence of SFC styles, and complete coverage of the index.

---

## 14. Testing motion in jsdom

jsdom has no WAAPI, IntersectionObserver or layout. The approach:

- **Fake `HTMLElement.prototype.animate`** that records `{ keyframes, options }` and exposes `finish()`, and assert on *what was asked of the browser* (target transform, easing being `linear(…)`, durations, delays). Delete the stub in `afterEach`.
- **Fake IntersectionObserver** with a `trigger(isIntersecting)` method.
- **Stub `getBoundingClientRect`** for FLIP and shared-layout maths. Expected transforms are exact strings, e.g. `translate(-190px, -80px) scale(0.25, 0.3333)`.
- **Real transitions for presence tests**: `@vue/test-utils` stubs `<transition>`/`<transition-group>` by default, so leave hooks never run. Pass `global.stubs: { transition: false, 'transition-group': false }`.
- v-model + rapid events: the child's prop updates on the next render, so `await nextTick()` between synthetic key presses (real users can't press twice in one tick).
- `CSS.supports` returns `true` in jsdom; spy on it to test fallbacks.
