# 01 · MUI (Material UI)

- **URL:** https://mui.com
- **Type:** React component library + ecosystem (MUI X, templates, Toolpad, Base/headless)
- **Studied:** 2026-12

## What it is
MUI is the most widely used React component library. Its core (Material UI, **v9** at the time of study) implements Google's **Material Design 2**, *not* Material 3. Styling uses **Emotion**, which is runtime CSS-in-JS.

## Strengths (what to learn)
| Area | Detail | WaveKit lesson |
|---|---|---|
| Breadth | 40+ core components, plus advanced data grid, date pickers and charts in MUI X | A kit is judged on breadth. We need a credible roadmap to parity. |
| Theming | One theme object (palette, typography, spacing, breakpoints, shape, component overrides) | One typed source of truth for tokens; overrides per component |
| `sx` prop | Inline, theme-aware, **responsive** style objects (`{ p: { xs: 1, md: 2 } }`) | Responsive props are loved. Consider responsive values on layout props. |
| Docs | Live demos, API tables generated from types, accessibility notes per component | Storybook autodocs + a11y addon + written guidance per component |
| Design assets | Figma kit with sync to code | Plan a Figma kit generated from our tokens (roadmap) |
| Business | Free core, paid templates and advanced components | Sustainable model: open core, premium blocks/templates later |

## Weaknesses (what to beat)
| Weakness | Why it matters | WaveKit answer |
|---|---|---|
| React only | Vue and Angular teams are excluded | Framework-agnostic `@wavekit/core` plus thin adapters |
| Material **2** look | Looks dated next to M3 Expressive | M3-Expressive-inspired motion and shapes, with our own visual identity |
| Runtime CSS-in-JS (Emotion) | Runtime cost, SSR complexity, style recalculation | Zero-runtime CSS variables and cascade layers |
| Motion is basic | Fixed durations and bezier curves, little gesture support | Spring tokens, gestures, shape morph |
| Touch is generic | Few touch-specific behaviours (drag, swipe, long-press) | Touch-native behaviours are first-class |

## Key takeaway
MUI sets the bar for **breadth, docs and theming ergonomics**. We beat it on **framework reach, motion, touch, and zero-runtime styling**.
