# Competitive Analysis: how WaveKit beats the field

> Synthesis of the 10 source studies in [`sources/`](./sources). Scores are qualitative judgements by the WaveKit team, from 0 (absent) to 5 (best in class).

## 1. The landscape in one table

| | MUI | Ant Design | Vuetify | ui-layouts | M3 (spec) | Motion | GSAP | Anime.js | Animate.css | **WaveKit (goal)** |
|---|---|---|---|---|---|---|---|---|---|---|
| Kind | React kit | React kit | Vue kit | Copy-paste blocks | Spec | Anim lib | Anim lib | Anim lib | CSS utils | **Multi-framework kit** |
| Vue support | 0 | 2 (community) | 5 | 0 | – | 4 (`motion-v`) | 4 | 4 | 5 | **5** |
| React / Angular | 5 / 0 | 5 / 2 (community) | 0 / 0 | 5 / 0 | – | 5 / 0 | 5 / 5 | 5 / 5 | 5 / 5 | **planned, same core** |
| Component breadth | 5 | 5 | 5 | 2 | – | 0 | 0 | 0 | 0 | 2 → 5 (roadmap) |
| Coherent design system | 4 | 5 | 4 | 1 | 5 | – | – | – | – | **5** |
| Physically-based motion tokens | 1 | 1 | 1 | 2 | 5 (spec only) | 4 | 3 | 3 | 1 | **5** |
| Touch-native gestures in components | 2 | 1 | 2 | 2 | 4 | 4 | 4 | 2 | 0 | **5** |
| Glass / material effects | 0 | 2 (preset) | 0 | 3 | 1 | – | – | – | – | **5** (real refraction) |
| Reduced-motion strategy | 2 | 2 | 2 | 1 | 4 | 4 | 3 | 4 | 3 | **5** (degrade, don't delete) |
| Zero-runtime styling | 1 (Emotion) | 1 (CSS-in-JS) | 4 | 5 (Tailwind) | – | – | – | – | 5 | **5** (CSS variables + layers) |
| Ecosystem (Figma, CLI, MCP, playground) | 5 | 5 | 5 | 3 | 5 | 4 | 5 | 4 | 2 | 1 → 4 (roadmap) |

## 2. Gaps nobody fills
1. **Vue-native and multi-framework from one core.** MUI and AntD are React-first, Vuetify is Vue-only, and ports lag behind.
2. **Spring motion *tokens* on the web.** M3 Expressive defines them, but there is no official web implementation. Animation libraries have springs, but no design tokens.
3. **Touch as a first-class citizen** *inside* components: drag-to-toggle, swipeable tabs, long-press tooltips, flick-to-dismiss sheets.
4. **Delight that is systematic.** ui-layouts has the wow factor but no system; the kits have the system but no wow.
5. **Liquid Glass done physically right**, with a safe fallback.

## 3. WaveKit's pillars
| Pillar | Implementation (today) |
|---|---|
| Framework-agnostic core | `@wavekit/core`: tokens, colour, springs, glass physics, DOM behaviours (ripple, tilt, focus trap, scroll lock). No framework imports. |
| Vue first, done completely | `@wavekit/vue`: 14 components, 8 composables, a directive and a plugin |
| Spring motion compiled to CSS | `springToCss()` → `linear()`, emitted as `--wk-spring-*` variables, with expressive and standard schemes |
| Touch-native | Pointer Events everywhere; `@media (hover: hover)` gating; 48 px targets; gestures with velocity |
| Liquid Glass | Snell's-law displacement maps in `core/glass`, `WGlass` with progressive enhancement |
| Accessibility | WAI-ARIA patterns, focus trap stack, `aria-disabled`, live regions, keyboard parity, reduced motion |
| Zero-runtime theming | OKLCH palettes from seeds → CSS variables; nested providers; WCAG AA tested |
| Quality | Vitest (unit, component, story smoke tests and token-usage guard), strict TS, Storybook with the a11y addon |

## 4. What we deliberately do *not* copy
- **Runtime CSS-in-JS** (MUI, AntD): it costs performance and complicates SSR.
- **Material-bound visuals** (Vuetify): WaveKit takes M3's *systems* (springs, roles, size classes), not its look.
- **Copy-paste distribution as the only model** (ui-layouts): we ship an installable, versioned library. Copy-paste blocks may come later as a complement.
- **Hover-only interactions** (most effect galleries).

## 5. Risks and mitigations
| Risk | Mitigation |
|---|---|
| Breadth gap vs. Vuetify/MUI | Roadmap ordered by usage frequency (see `docs/ROADMAP.md`) |
| `backdrop-filter: url()` is Chromium-only | Automatic frosted fallback; feature detection |
| `linear()` support in old browsers | `linear()` is widely supported in evergreen browsers since 2023. Older browsers ignore it, and the transition falls back to the default `ease`. |
| Maintaining 3 adapters | Logic lives in core; adapters stay thin. Shared story and test specs. |
