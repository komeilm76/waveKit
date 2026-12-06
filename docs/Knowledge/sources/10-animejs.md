# 10 · Anime.js (v4)

- **URL:** https://animejs.com
- **Type:** Lightweight, **modular** JS animation library (with an online editor)
- **Studied:** 2026-12

## Highlights
| Module | Detail | Lesson |
|---|---|---|
| Modular imports | About 0.7–7.3 kB per module; import only what you use | WaveKit core is tree-shakeable (pure ESM, `sideEffects` limited to CSS) |
| Timeline | Sequencing with offsets | (as GSAP) |
| **Stagger** | Delays by index, from center or edges, **2-D grid stagger** with an origin | Roadmap: grid stagger utility (`--wk-stagger-index` today) |
| ScrollObserver | Scroll-linked playback | (as above) |
| **Layout API** | Animates enter, leave and layout changes in flex/grid automatically | Confirms the value of automatic FLIP in lists |
| Text | `splitText`, scramble effects | Roadmap effects |
| SVG | Morph, line drawing, motion path | `WCheckbox` uses stroke drawing (`pathLength=1`) |
| **Scope API** | Animations scoped to a root and **media queries** (including reduced motion) and auto-reverted | Matches our approach: motion adapts to `prefers-reduced-motion` and the window size class |

## Key takeaway
Small modules, smart staggering, layout animation and **media-query-scoped motion** are the patterns to keep.
