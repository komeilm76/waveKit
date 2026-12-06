# Liquid Glass: physics and implementation

> **Status:** implemented in `@wavekit/core/glass` (pure functions, unit tested) and `WGlass` (Vue).
> **Source:** kube.io article (Sep 2025); see [sources/06](./sources/06-kube-liquid-glass.md).

## 1. The model
A glass slab is flat in the middle. Near its edges, the **bezel** of width `b` curves down. Light coming from the backdrop refracts at the curved surface, so the backdrop appears **displaced** near the edges. Displacement is zero in the flat centre.

### Height functions, with x ∈ [0, 1] (0 = outer edge, 1 = start of the flat area)
| Surface | h(x) | Character |
|---|---|---|
| Convex circle | √(1 − (1 − x)²) | Strong, quick bend |
| **Convex squircle** (default) | ⁴√(1 − (1 − x)⁴) | Soft, Apple-like |
| Concave | 1 − convex | Inverts the image; avoid |
| Lip | mix(convex, concave, smootherstep(x)) | Raised rim, used for switch-like controls |

## 2. Refraction with Snell's law (vector form)
`n₁·sin θ₁ = n₂·sin θ₂`, with air n₁ = 1 and glass n₂ = `ior` = 1.5 (1.33 ≈ water). WaveKit uses the vector form, `η = n₁/n₂`.

For each of 127 radial samples x (`refractionProfile`):
1. `height = h(x) · thickness`; slope `h'(x) · thickness / bezel`, computed by central difference (δ ≈ 0.001).
2. Surface normal `n = (−slope, 1) / |…|`. The incident ray goes straight down, `i = (0, −1)`, so `cos θᵢ = n_y`.
3. `k = 1 − η²(1 − cos²θᵢ)`. If k < 0 (total internal reflection) or there is no glass, the displacement is 0.
4. Refracted ray `r = η·i + (η·cos θᵢ − √k)·n`.
5. The ray travels through the glass height down to the backdrop plane: `travel = height / −r_y`, and the lateral displacement is `r_x · travel`.
6. The result is a **radial profile** of signed displacements plus `maxDisplacement`, computed once and then rotated around the shape.

## 3. Encoding the displacement map
For every pixel, find the distance to the rounded-rectangle edge and the direction toward the inside, then look up the profile:

```
R = 128 + (dx / max) · 127
G = 128 + (dy / max) · 127
B = 128, A = 255
```

### Gotcha: the SVG scale factor
The SVG spec defines `P'(x,y) = P(x + scale·(R/255 − 0.5), …)`. A *full* channel (255) shifts by only `scale/2`. **WaveKit therefore sets `scale = 2 × maxDisplacement`** (`createDisplacementMap` returns this as `scale`).

Channels are 8-bit, so precision is max/127 px. Keep `thickness` reasonable, or stepping becomes visible.

## 4. The filter graph (`WGlass`)
```
SourceGraphic (backdrop)
  → feGaussianBlur(stdDeviation = blur)              soft frosting before bending
  → feDisplacementMap(in2 = map, scale = s·refraction, R/G channels)
  → feColorMatrix(saturate 1.6)                      vivid "glass" colour
  → feBlend(screen) with feImage(specular) faded by feComponentTransfer(slope = specular)
```
- `color-interpolation-filters="sRGB"` is **required**. In linearRGB, 128 is not neutral, and the whole image shifts.
- The filter is applied with `backdrop-filter: url(#id)` (inline style).
- `refraction` multiplies `scale`, so animating it is cheap (no map rebuild).

## 5. Specular rim light
`createSpecularMap` produces a white rim whose alpha follows the bezel slope and a light direction. It is blended with `screen`, so it brightens without washing out the image.

## 6. Browser support and fallback
| Engine | Behaviour |
|---|---|
| Chromium (Chrome, Edge, Opera, Android WebView) | Real refraction via `backdrop-filter: url()` |
| Safari / WebKit, Firefox | **Frosted fallback**: `blur(blur + 10px) saturate(180%) brightness(1.05)`, inset rim highlights and a soft drop shadow |

Detection uses `supportsSvgBackdropFilter()`, which checks Chromium-only capability. The `fallback` prop forces the fallback for comparison.

## 7. Performance rules
- Maps are size-dependent. They rebuild only when the **rounded** size changes, debounced 60 ms through `ResizeObserver` (`borderBoxSize`).
- Generating a map costs roughly `width × height` operations, using precomputed radial samples. Avoid giant glass surfaces.
- Do not animate glass size continuously; animate `refraction`, opacity or position instead.

## 8. Design guidance
- Glass needs **something behind it**: colourful content, images or gradients. On a flat background it is invisible.
- Keep text on glass high-contrast: the `tint` prop (`light`/`dark`) plus a text shadow if needed.
- Use glass for **floating controls** (players, toolbars, FABs, sheets), not for dense content.
