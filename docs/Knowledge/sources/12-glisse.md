# 12 · Glisse — Liquid Glass for React (Kelvin Zhang)

- **URL:** https://glisse.kelvinzhang.ca/
- **Type:** React component library: Liquid Glass primitives whose glass "bends, frosts and lights what's behind it"
- **Studied:** 2026-12 (re-read)
- **Claimed support:** Chrome **and Safari** — noteworthy, since `backdrop-filter: url(#filter)` is Chromium-only ([06-kube](./06-kube-liquid-glass.md)); a Safari path (WebGL/canvas sampling) is plausible. Study the technique before claiming browser parity in WaveKit.

## The Safari technique (studied 2026-12, the open item closed)

Safari cannot apply an SVG filter to a **backdrop** (WebKit bug 245510) — the same wall our engine
hits. Glisse's answer is **opt-in backdrop marking**: content marked `data-glisse-backdrop` is
painted into one shared **WebGL2 canvas** and the glass bends that texture, so Safari bends for
real over marked content; unmarked content gets frost + lit rim without the bend (identical to our
fallback). The field's three viable Safari strategies, with their prices:

1. **Mark + WebGL canvas** (Glisse): bends the real page. Costs: a texture pipeline with limits
   (Glisse: ~8 MP — keep marked content under ~5,000 CSS px tall on phones or window it), band
   repaints as marked content changes, and a live-DOM filter path that runs on Safari's **CPU**
   (~40 ms/frame at 1200×800@2x) — fine for still glass, heavy for a moving lens.
2. **In-place `filter: url()`** (samasante/liquid-glass): Safari *does* SVG-filter an element's own
   subtree, so glass can bend **its own children** cross-browser — not the page behind it.
3. **Copy-based** (`refract={node}`): bend a copy the app hands over; no page-wide machinery.

Geometric convergence worth recording: Glisse's bend band is **three tenths of the shorter side,
capped at 36 px, reaching as far again inward** — the same numbers as our `bezel: 'auto'` and the
rim's inward reach. Independent confirmation of the geometry, from a different codebase.

**WaveKit's decision (§43):** keep the frosted fallback for arbitrary DOM in Safari/Firefox (the
field's consensus degradation: frost, tint and rim light, never broken); the mark-and-WebGL path is
a roadmap item whose constraints are now known, and the in-place `filter: url()` capability is the
bridge for self-contained glass (a glass that owns its content) if needed.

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
