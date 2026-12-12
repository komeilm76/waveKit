# Motion System: springs, transitions, transforms, perspective

> **Status:** implemented in `@wavekit/core/motion` and `@wavekit/core/styles/motion.css`, and used by every component.

## 1. Why springs instead of durations
A cubic-bezier with a fixed duration has no physics. If you interrupt it, it restarts or jumps, and it feels the same for a 4 px thumb and a full-screen sheet. A **spring** is a damped harmonic oscillator:

```
m·x'' + c·x' + k·(x − target) = 0
```

| Parameter | Effect |
|---|---|
| stiffness `k` | Higher means faster |
| damping ratio `ζ = c / (2√(k·m))` | 1 = no overshoot, below 1 = bounce, above 1 = sluggish |
| mass `m` | Inertia (WaveKit uses 1) |
| initial velocity `v₀` | Lets a spring **continue a gesture** (flick) |

WaveKit solves this **analytically** (closed form for under-, critically- and over-damped cases). The result is exact and frame-rate independent, so the motion is identical on a 60 Hz phone and a 144 Hz monitor.

## 2. Tokens (M3 Expressive model)
`--wk-spring-{fast|default|slow}-{spatial|effects}` plus `…-duration`, in two schemes:

| Token | Expressive (ζ, k) | Standard (ζ, k) | Use |
|---|---|---|---|
| fast-spatial | 0.6, 800 | 0.9, 1400 | Switch thumb, button press, slider thumb, tab label |
| default-spatial | 0.8, 380 | 0.9, 700 | Sheets, cards, panels, tab indicator |
| slow-spatial | 0.8, 200 | 0.9, 300 | Full-screen, flip cards |
| fast-effects | 1, 3800 | 1, 3800 | State layers, colour |
| default-effects | 1, 1600 | 1, 1600 | Background and shadow changes |
| slow-effects | 1, 800 | 1, 800 | Large cross-fades |

**Rule:** spatial properties (transform, size, radius) use *spatial* springs; colour and opacity use *effects* springs, which never overshoot. A colour that "bounces" past its target looks like a glitch.

The scheme is switched with `data-wk-motion="standard"` on any subtree (`WThemeProvider :motion`).

## 3. From physics to CSS: `springToCss()`
1. Simulate the normalised spring (0 → 1) until it settles. "Settled" means within 0.1 % of the target and slower than 0.01 per second; the step is 1/240 s.
2. Sample the curve.
3. Simplify it with **Ramer–Douglas–Peucker**, using vertical error ≤ 0.002, to keep the `linear()` string short.
4. Emit `linear(0, 0.1 4%, …, 1)` plus the settle duration in ms.

```css
.wk-switch__thumb {
  transition: transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial);
}
```
The result is a real spring running on the **compositor thread**, with zero JavaScript per frame. Browsers without `linear()` ignore the value, and the transition falls back to the default `ease`. Nothing breaks.

### When JS springs are still used
Direct manipulation (pointer-following), where the target changes every frame: card **tilt** (`attachTilt`) and the `useSpring()` composable. They use `SpringSimulation`, which keeps velocity between retargets, so fast mouse moves never snap.

## 4. Easing and duration tokens (non-spring)
For loops, exits and indeterminate animations, where springs add nothing:

| Easing token | Curve | Use |
|---|---|---|
| `--wk-ease-standard` | cubic-bezier(0.2, 0, 0, 1) | General |
| `--wk-ease-emphasized-decelerate` | cubic-bezier(0.05, 0.7, 0.1, 1) | Non-spring entrances |
| `--wk-ease-emphasized-accelerate` | cubic-bezier(0.3, 0, 0.8, 0.15) | **Exits** |
| `--wk-ease-overshoot` | cubic-bezier(0.34, 1.56, 0.64, 1) | Pop-ins |

Durations run from `--wk-duration-short1` (50 ms) to `--wk-duration-extra-long4` (1000 ms), following the M3 scale.

## 5. Choreography patterns used in components
| Pattern | Where | Detail |
|---|---|---|
| **Grow from origin** | Dialog | `transform-origin` = last pointer-down position (within 1.5 s); falls back to centre for keyboard |
| **Directional slide** | Tabs | Panels enter from the side you navigated toward |
| **Elastic indicator** | Tabs | Leading edge on a *fast* spring and trailing edge on a *slow* one, so it stretches and then contracts |
| **Squash on press** | Button, Card, Slider thumb | Scale 0.96–0.985 or a narrower thumb; the corner radius morphs |
| **Velocity hand-off** | Sheet | Flick speed above 0.6 px/ms dismisses even with a short drag |
| **Rubber band** | Sheet (dragging up) | Resistance `−√(−dy)·2`: it moves, but less and less |
| **Fast in, faster out** | Transitions, Dialog, Tooltip | Enter uses a spring of about 300–650 ms; exit takes 150–200 ms and accelerates |
| **Stagger** | `WTransition group`, `.wk-animate` | `--wk-stagger-index × --wk-stagger` (UI-scale, about 40 ms) |
| **FLIP moves** | `WTransition group` | Leaving items are absolutely positioned so siblings glide into place |
| **Stroke drawing** | Checkbox | `pathLength="1"` plus a `stroke-dashoffset` animation |

## 6. Transforms, perspective and 3D
- **Perspective tokens:** near 400 px (strong depth), default 800 px and far 1600 px.
- **Tilt:** `rotateX/rotateY` up to `tiltMax` (8° by default) with `transform-style: preserve-3d`; the media layer sits at `translateZ(24px)` for parallax; a radial **glare** follows the pointer (`--wk-glare-x/y`).
- **Flip card:** `rotateY(180deg)` with `backface-visibility: hidden` on a slow spatial spring (see the Foundations/Motion story).
- **Shape morph:** animate `border-radius` (and rotation) on a spatial spring. This is cheap, and it is the M3 Expressive signature.
- **Aspect ratio:** native `aspect-ratio` (`WAspectRatio`, `WCard mediaRatio`) avoids layout shift while media loads.

## 7. Reduced motion: degrade, don't delete
Two triggers: the OS setting `prefers-reduced-motion: reduce`, or the app policy `reducedMotion: 'always'`, which sets `data-wk-reduced-motion="true"`.

| Motion type | Under reduced motion |
|---|---|
| Entrances and exits (slide, zoom, flip) | Distances collapse to 0 (`--wk-animate-distance: 0px`), so they become **cross-fades** |
| Springs on direct feedback (press scale) | Removed (`transform: none`) |
| Attention seekers (shake, wobble, tada…) | **Removed entirely** (no information) |
| Tilt and parallax | Disabled |
| Spinners | Kept, but slower (users still need to know something is happening) |
| Tab indicator | Jumps (0 ms) |

## 8. Animation catalogue (`.wk-animate--*`)
Entrances and exits: fade (±up/down/left/right), scale, zoom, blur, flip-x/y, rotate, slide (4 directions).
Attention: pulse, heartbeat, shake-x/y, head-shake, wobble, jello, rubber-band, tada, bounce, flash.
Modifiers: `--faster`, `--fast`, `--slow`, `--slower`, `--infinite`, `--delay-1..5` (100 ms steps).

**Fill mode.** Entrances, attention seekers and `.wk-reveal` use `animation-fill-mode: backwards`: the first keyframe holds through the delay, and once the animation ends the element is its own style again (every one of them ends at the natural style). Only the exits (`fade-out`, `fade-out-up`, `fade-out-down`, `scale-out`, `zoom-out`, `blur-out`) fill `both`, so the element stays hidden until it is removed; scroll parallax and shrink fill `both` too, as they are driven by the scroll position. A forward fill would keep the animation applied for good: it pins `transform: none` over the element's own transforms (a card's hover lift), and in Chromium an opacity animation that is still applied makes the element a *backdrop root*, so Liquid Glass inside it refracts nothing (see liquid-glass.md §13).

## 9. Testing motion
- `spring.test.ts` checks the analytic solution against numerical integration, settle times, `linear()` monotonic endpoints, and that critically damped springs never overshoot.
- `tokens-sync.test.ts` checks that the generated CSS equals the TS source of truth.
- `composables.test.ts` checks that `useSpring` moves toward its target and settles, and jumps immediately under reduced motion.
