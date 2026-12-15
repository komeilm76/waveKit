# 12 · Glisse — Liquid Glass for React (Kelvin Zhang)

- **URL:** https://glisse.kelvinzhang.ca/
- **Type:** React component library: Liquid Glass primitives whose glass "bends, frosts and lights what's behind it"
- **Studied:** 2026-12 (re-read)
- **Claimed support:** Chrome **and Safari** — noteworthy, since `backdrop-filter: url(#filter)` is Chromium-only ([06-kube](./06-kube-liquid-glass.md)); a Safari path (WebGL/canvas sampling) is plausible. Study the technique before claiming browser parity in WaveKit.

## The prop vocabulary (the field's contract)

| Glisse | WaveKit (`WGlass`) | Meaning |
|---|---|---|
| Size | `radius` (+ box) | The object's size; the bezel scales with it |
| Depth | `bezel` / thickness | How far the curved rim reaches into the object |
| Bend | `edge` / material bend | Convex vs concave: which way the rim bends light |
| Dispersion | `dispersion` | Chromatic splitting at the rim (R/G/B maps) |
| Zoom | `zoom` / materials' `optics.zoom` | The whole-surface lens magnification |
| Frost | `frost` / presets | Diffusion strength (clear → frosted) |

The near-1:1 overlap is the strongest external validation of the kit's surface contract: size, depth, bend, dispersion, zoom, frost are the six knobs a glass primitive needs. The kit's own additions Glisse does not expose: specular/rim-light control, tint wash, dispersion as three-channel maps, the reduced-quality resize stream, fallbacks.
