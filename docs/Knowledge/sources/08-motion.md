# 08 · Motion (motion.dev, formerly Framer Motion)

- **URL:** https://motion.dev
- **Type:** Animation library for React, **Vue (`motion-v`)** and vanilla JS
- **Studied:** 2026-12

## Architecture
A **hybrid engine**. It uses the Web Animations API (WAAPI) where possible, which runs off the main thread for transform and opacity, and falls back to a JS engine for everything else (springs with velocity, SVG paths, independent transforms). A minimal `animate()` is about 3.2 kB, and `LazyMotion` defers features.

## Feature map
| Feature | Detail | WaveKit relevance |
|---|---|---|
| Declarative props | `initial`, `animate`, `exit`, `whileHover`, `whilePress`, `whileInView` | Good mental model for a future `<WMotion>` component |
| Springs | `{ type: 'spring', visualDuration, bounce }`; velocity-preserving interruptions | WaveKit's `fromBounce({ duration, bounce })` uses the same parameterisation |
| Layout animations | `layout` and `layoutId` (shared element) via FLIP | Roadmap: shared-element transitions (card → dialog) |
| Exit animations | `AnimatePresence` | Vue has `<Transition>` natively; `WTransition` builds on it |
| Scroll | `scroll()` and `useScroll` backed by `ScrollTimeline` where available | Roadmap: scroll-driven utilities |
| Gestures | **press is keyboard-accessible**, **hover ignores touch** (avoids sticky hover), drag with momentum and constraints | Adopted: `@media (hover: hover)` gating, pointer-type checks, Enter/Space parity |
| Vue | `motion-v`: `<motion.div :initial :animate :whileHover :whilePress>`, Nuxt module | Considered as a dependency, but rejected (see below) |

## Decision: why WaveKit has its own spring engine
- Components need springs **in CSS** (compositor, zero JS per frame), which means compiling springs to `linear()`.
- We need identical motion across Vue, React and Angular from one core.
- We need tokenised springs (M3 schemes), not ad-hoc parameters.

Motion remains a great companion library for app-level choreography, and it is compatible with WaveKit.

## Key takeaway
Adopt Motion's **gesture semantics** (press = keyboard-accessible; hover ≠ touch) and its **spring parameterisation**. Keep component motion in CSS.
