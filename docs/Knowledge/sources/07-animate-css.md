# 07 · Animate.css (v4)

- **URL:** https://animate.style
- **Type:** Pure-CSS animation utility classes
- **Studied:** 2026-12

## API
```html
<h1 class="animate__animated animate__bounce animate__delay-2s">Hi</h1>
```
| Feature | Detail |
|---|---|
| Base class | `animate__animated` plus `animate__<name>` |
| Categories | Attention seekers (bounce, flash, pulse, rubberBand, shakeX/Y, headShake, swing, tada, wobble, jello, heartBeat), back in/out, bouncing, fading, flippers, lightspeed, rotating, specials (hinge, jackInTheBox, rollIn/Out), zooming, sliding |
| CSS variables | `--animate-duration`, `--animate-delay`, `--animate-repeat` |
| Utility classes | Speed (`slow`, `slower`, `fast`, `faster`), delay (`delay-1s` … `5s`), repeat (`repeat-1..3`, `infinite`) |

## Best practices it documents (adopted by WaveKit)
1. Animate only when it **adds meaning**; avoid decoration that distracts.
2. **Do not animate large or root elements** (layout and paint cost, and motion sickness).
3. **Avoid infinite animations** except tiny, essential indicators.
4. Use `animation-fill-mode: both`. (waveKit departs here: entrances fill `backwards` and only exits fill `both`; see motion-system.md §8.)
5. **Honour `prefers-reduced-motion`.**

Gotchas: inline elements need `display: inline-block` for transforms. Use `overflow: hidden` on the parent to avoid scrollbars during slide-ins.

## WaveKit adaptation (`@wavekit/core/styles/motion.css`)
| Animate.css | WaveKit |
|---|---|
| `animate__animated animate__fadeInUp` | `wk-animate wk-animate--fade-in-up` |
| Second-scale delays (1s…5s) | UI-scale delays (100 ms steps) plus built-in stagger via `--wk-stagger-index` |
| Fixed cubic-bezier | Spring `linear()` and M3 easing tokens |
| Reduced motion: animation removed | Movement distances collapse to 0, so entrances become **cross-fades** (meaning kept). **Attention seekers are removed entirely**, because they carry no information. |
| Global `--animate-*` | `--wk-animate-duration/easing/delay/repeat/distance/scale` |

## Key takeaway
The class API is excellent for quick wins. WaveKit keeps that simplicity and adds **tokens, springs, staggering and smarter reduced-motion behaviour**.
