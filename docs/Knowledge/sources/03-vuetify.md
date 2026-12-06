# 03 · Vuetify

- **URL:** https://vuetifyjs.com
- **Type:** Vue 3 Material component framework — **WaveKit's most direct competitor**
- **Studied:** 2026-12 (v4.3.6)

## What it is
The leading Vue Material Design framework, with a very complete ecosystem:
- **Vuetify0**: headless primitives.
- **Play**: an online playground.
- **Studio**: visual tooling.
- **MCP server**: for AI assistants.
- Snippets, a Figma kit, an ESLint plugin, a Vite loader with automatic tree-shaking, and a CLI.

The v4.3 release added data table filtering, MD3-style tabs, and SSR layouts without layout shift.

## Strengths
| Area | WaveKit lesson |
|---|---|
| Huge component set (data table, date picker, virtual scroll, layouts) | Parity on the essentials first, then the differentiators |
| Ecosystem tooling (MCP, Play, ESLint, loader) | The ecosystem *is* the product. Plan a playground, an MCP server and codemods. |
| Headless layer (Vuetify0) | Our `@wavekit/core` plays this role and is framework-agnostic as well |
| SSR-safe layout | All WaveKit components must be SSR-safe: no `window` at module scope, `useId` for IDs |

## Weaknesses
| Weakness | WaveKit answer |
|---|---|
| Material-bound visual language; hard to make it look "not Google" | Neutral, expressive identity; seed-based theming; glass material |
| Heavy (CSS + JS); global styles | Cascade layers, no global reset, per-component CSS |
| Motion: CSS transitions with fixed durations | Physically-based springs, gesture-driven motion |
| Vue only | Core plus adapters |

## Key takeaway
Vuetify wins on **completeness and ecosystem**. WaveKit must win on **feel**: motion, touch, glass and polish. It also needs a lighter footprint, and a credible roadmap toward ecosystem parity.
