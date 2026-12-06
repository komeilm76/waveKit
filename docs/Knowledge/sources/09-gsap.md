# 09 · GSAP (GreenSock Animation Platform)

- **URL:** https://gsap.com
- **Type:** Professional JS animation platform
- **Studied:** 2026-12

## Core capabilities
| Tool | What it does | Lesson for WaveKit |
|---|---|---|
| **Tweens and timelines** | Sequence, overlap (`"-=0.2"`), nest, label, scrub, reverse | Choreography matters: stagger and overlap make UI feel orchestrated |
| **CustomEase** | Arbitrary easing curves from SVG paths | Our `linear()` springs serve the same goal in pure CSS |
| **ScrollTrigger** | Pin, scrub, snap and toggle animations on scroll | Roadmap: scroll-driven effects (prefer native `animation-timeline` first) |
| **SplitText** | Split into chars, words and lines for staggered text | Roadmap: text reveal effects (screen-reader safe: keep the original text accessible) |
| **Flip** | FLIP layout transitions, including **reparenting** | `WTransition group` uses FLIP moves; roadmap: shared element |
| **Draggable + Inertia** | Drag with momentum, bounds and snapping | Used in spirit: switch drag, sheet flick-to-dismiss with velocity |
| **Observer** | Unified wheel, touch and pointer gesture events | Our pointer-events-first approach |
| **MorphSVG** | Morph between arbitrary SVG paths | Inspiration for shape morphing (M3 shapes) |

## Strengths and weaknesses
- **Strengths:** unmatched control and reliability, great docs, framework-agnostic.
- **Weaknesses for a UI kit:** imperative, JS-per-frame for most effects, and not a component system.

## Key takeaway
GSAP teaches **choreography** (timelines, stagger, overlap) and **physical gestures** (inertia, snapping). WaveKit brings these *into components* with tokens.
