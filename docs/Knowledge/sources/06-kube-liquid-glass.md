# 06 · kube.io — "Liquid Glass" with CSS & SVG

- **URL:** https://kube.io (article, September 2025)
- **Type:** Technique deep-dive: recreating Apple's Liquid Glass refraction on the web
- **Studied:** 2026-12 — full write-up of the physics in [../liquid-glass.md](../liquid-glass.md)

## Summary
The article models a glass object as a **height field** near its edge (the "bezel"). It computes how light refracts through that bezel using **Snell's law**, and encodes the result as a displacement map. An SVG `feDisplacementMap` then warps the backdrop through `backdrop-filter: url(#filter)`.

## Key facts recorded
| Fact | Value / detail |
|---|---|
| Refractive indices | air n₁ = 1, glass n₂ = 1.5 |
| Bezel height functions on x ∈ [0, 1] | convex circle `√(1−(1−x)²)` · **convex squircle** `⁴√(1−(1−x)⁴)` (preferred: softer, Apple-like) · concave `1 − convex` (avoid: it inverts the image) · **lip** = blend of convex and concave with smootherstep (used for the switch) |
| Surface normal | Numerical derivative of the height function (δ ≈ 0.001) |
| Optimisation | Precompute 127 radial samples once, then rotate them around the shape |
| Map encoding | R = 128 + dx·127, G = 128 + dy·127, B = 128, A = 255 |
| Filter | `feDisplacementMap` with `xChannelSelector=R`, `yChannelSelector=G`, `scale` = max displacement, `color-interpolation-filters: sRGB` |
| 8-bit limit | Displacement resolution is limited by the 8-bit channels (±127 steps) |
| Animation | Animate the filter `scale` to fade refraction in and out cheaply |
| Specular | A rim-light highlight via a second `feImage` and `feBlend` |
| Browser support | `backdrop-filter: url()` works in **Chromium only**. Safari and Firefox need a fallback (blur). |
| Resize | The map depends on size, so it must be regenerated on resize |
| Demos | Magnifier, search box, switch, slider, music player |

## Re-read confirmation (2026-12)
The four surface functions and their guidance hold: concave pushes rays **outside** the glass
(sampling beyond the object — avoid; Apple favours convex except the Switch's lip), displacement is
symmetric around the bezel (compute once per distance, rotate around the shape), and the squircle's
flat→curve transition keeps refraction gradients smooth when stretched — exactly the kit's
convex-circle default and lip-on-switch split.

## WaveKit decisions
1. Implemented in `@wavekit/core/glass` as pure functions (`surfaceFunctions`, `refractionProfile`, `createDisplacementMap`, `createSpecularMap`), with unit tests.
2. **SVG spec detail:** displacement = `scale × (C − 0.5)`. A full channel value therefore moves `scale / 2` px, so WaveKit uses **`scale = 2 × maxDisplacement`**.
3. `WGlass` detects support (`supportsSvgBackdropFilter()`). Otherwise it renders a frosted fallback (blur, saturate, rim light).
4. Maps rebuild only on real size changes, debounced through `ResizeObserver`.

## Key takeaway
Real refraction is possible today in Chromium. Progressive enhancement makes it safe everywhere else.
