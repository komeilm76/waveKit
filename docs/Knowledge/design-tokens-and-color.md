# Design Tokens & Colour

> **Source of truth:** TypeScript in `@wavekit/core/src/tokens` and `src/motion`.
> **Output:** `packages/core/src/styles/tokens.css`, **generated** by `npm run tokens -w @wavekit/core`. Never edit it by hand; a test fails if it drifts.

## 1. Token pipeline
```
TS tokens (scales, motion, seeds)
   │  createColorScheme(seeds, mode)  springToCss(...)
   ▼
renderTokensCss()  ──►  tokens.css  (:root, [data-wk-theme=dark], @media prefers-color-scheme, [data-wk-motion=standard])
   ▼
Components read only var(--wk-*)   ◄── a test asserts every used var is defined
```

## 2. Colour: why OKLCH
OKLCH (lightness, chroma, hue) is perceptually uniform: equal numeric steps look equal, and changing the hue does not change perceived lightness the way it does in HSL. That makes generated palettes predictable and accessible.

### Tone mapping (lesson learned)
M3 "tones" (0–100) are **CIELAB L\***, not OKLab L. Mapping tone → OKLab L linearly produced near-black dark surfaces (#010101). WaveKit converts tone → L\* → OKLab L (`toneToOklabL`). See engineering-lessons.md.

### Palettes and roles
`tonalPalette(seed)` keeps hue and chroma (with gamut mapping) and samples tones. Roles follow M3:

| Role | Light tone | Dark tone |
|---|---|---|
| `primary` / `on-primary` | 40 / 100 | 80 / 20 |
| `primary-container` / `on-primary-container` | 90 / 10 | 30 / 90 |
| `surface` / `on-surface` | n98 / n10 | n6 / n90 |
| `surface-container-lowest…highest` | n100, 96, 94, 92, 90 | n4, 10, 12, 17, 22 |
| `outline` / `outline-variant` | nv50 / nv80 | nv60 / nv30 |

There are six accent roles: primary, secondary, tertiary, error, success and warning. Neutral palettes derive from the neutral seed (or primary) at very low chroma, which gives subtly tinted greys.

### Defaults generated
| Role | Light | Dark |
|---|---|---|
| primary | #493cdb | #b8c2ff |
| primary-container | #dbe1ff | #3715bd |
| surface | #f8f9ff | #121317 |
| surface-container | #ecedf3 | #1e1f23 |
| outline | #747683 | #8d909d |

### Accessibility guarantee
`color.test.ts` checks **WCAG AA (≥ 4.5:1)** for every `role` / `on-role` and `container` / `on-container` pair, in both modes, for the default seeds *and* for deliberately difficult seeds (rose `#e11d48`, yellow `#facc15`, teal `#14b8a6`; yellow is the classic contrast trap). The Storybook *Foundations/Color roles* story shows the ratios live.

## 3. Scales
| Scale | Tokens |
|---|---|
| Radius | `--wk-radius-none (0), xs (4), sm (8), md (12), lg (16), lg-plus (20), xl (28), xl-plus (32), 2xl (48), full` |
| Spacing | 4 px grid |
| Type | `--wk-type-{display,headline,title,body,label}-{lg,md,sm}-{size,line-height,weight,tracking}` |
| Elevation | `--wk-elevation-0…5` (layered shadows) |
| State layers | `--wk-state-hover .08, focus .10, pressed .12, dragged .16` |
| Z-index | `--wk-z-base 0, raised 10, dropdown 1000, sticky 1100, overlay 1300, modal 1400, popover 1500, toast 1600, tooltip 1700` |
| Touch target | `--wk-target-min: 48px` |
| Perspective | `--wk-perspective-near/default/far` (400/800/1600 px) |
| Blur | `--wk-blur-sm/md/lg` |
| Motion | `--wk-spring-*`, `--wk-ease-*`, `--wk-duration-*` (see motion-system.md) |

## 4. Theming at runtime
- **Mode:** `data-wk-theme="light|dark"`. Without it, `prefers-color-scheme` applies.
- **Scoped themes:** `WThemeProvider` can be nested. Custom `seeds` are turned into inline CSS variables on its root only.
- **Motion scheme:** `data-wk-motion="standard"`.
- **Cascade layers:** `@layer wavekit.base, wavekit.components, wavekit.utilities`. App CSS outside the layers always wins, with no `!important` wars and no global reset.

## 5. Future
A Figma variables export generated from the same TS, a theme editor UI, and presets (Glass, Minimal, Playful) as in Ant Design.
