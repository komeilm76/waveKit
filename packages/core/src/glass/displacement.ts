/**
 * Liquid Glass — physically-based refraction for the web.
 *
 * Implements the technique described by kube.io ("Liquid Glass in the Browser:
 * Refraction with CSS and SVG", 2025):
 *
 *  1. Describe the glass bezel with a *surface function* f(x): 0 at the outer edge → 1 where
 *     the flat top begins.
 *  2. For one radius ("half-slice"), ray-trace a vertical ray through the surface with
 *     Snell's law (n₁ = 1 air → n₂ = 1.5 glass) and record how far it lands from where it
 *     would have landed without glass. The field is symmetric around the bezel, so this
 *     1-D profile is reused for every point on the border.
 *  3. Normalise the profile, then paint a 2-D displacement map (R = x, G = y, 128 = neutral)
 *     for a rounded rectangle, using the border normal as the displacement direction.
 *  4. Feed the map to `<feDisplacementMap>`; apply as `backdrop-filter: url(#id)` (Chromium)
 *     or `filter` on content. Add a rim-light specular map on top.
 *
 * Beyond kube.io, after studying iOS 26's glass (docs/Knowledge/liquid-glass.md §9–10):
 *  - no fold-over (`minScale`): the raw profile mirrors the backdrop near a steep rim;
 *  - dispersion (`createDispersionMaps`): red and blue refract a little more / less than green,
 *    only in the outer band of the rim, so content crossing the edge fringes and labels stay clean;
 *  - a feathered edge (`createEdgeMask`) and a highlight that peaks just inside the edge
 *    (`createSpecularMap({ soften })`), for glass whose outline should read soft, like the tab
 *    bar's lifted selection bubble.
 *
 * And after the system's own bevel (§13): `bevelBand` and `systemProfile` give the strong, size-aware
 * rim of iOS 26 surfaces, and `createRimLightMap` its key-and-fill rim light as a white overlay.
 */
import { clamp, smootherstep } from '../utils/math.ts'

export type GlassSurface = 'convex-circle' | 'convex-squircle' | 'concave' | 'lip'

/**
 * The bezel profiles (kube.io's four surface functions). Convex surfaces rise from the outer edge
 * to the flat top: rays bend toward the centre and stay inside the glass (a magnifying dome).
 * The other two diverge, and they are **not** interchangeable:
 *
 * - `concave` — the pure bowl (`1 − squircle`): every rim sample pushes **outward**, past the glass
 *   boundary, and the centre minifies with it. One concave behaviour everywhere.
 * - `lip` — convex on the outside, concave in the middle (`mix(squircle, concave,
 *   smootherstep(x))`): the outer rim refracts inward like a dome while the interior zooms **out**
 *   — kube.io's switch knob ("the centre slider zoomed out, while the edges refract the inside").
 *   At knob proportions the handover between the two is inherently steeper than the no-fold guard
 *   allows (raw local scale −4.9 at bezel 10 / thickness 14; fold-free only from bezel ≈ 24 with
 *   thickness ≤ 6), so the guard flattens its rim into a hollow ring — built-in controls express
 *   the lip as a composed convex bevel + minifying lens instead (see `WSwitch glassCurvature
 *   "lip"`), which keeps both halves fold-free.
 */
const convexCircle = (x: number) => Math.sqrt(Math.max(0, 1 - (1 - x) ** 2))
const convexSquircle = (x: number) => Math.max(0, 1 - (1 - x) ** 4) ** 0.25
const concave = (x: number) => 1 - convexSquircle(x)
const lip = (x: number) => {
  const t = smootherstep(x)
  return convexSquircle(x) * (1 - t) + concave(x) * t
}

/** Height functions: input = normalised distance from the outer edge (0 … 1). */
export const surfaceFunctions: Record<GlassSurface, (x: number) => number> = {
  'convex-circle': convexCircle,
  'convex-squircle': convexSquircle,
  concave,
  lip,
}

export interface RefractionOptions {
  surface?: GlassSurface
  /** Bezel width in px (the curved band around the edge). */
  bezel: number
  /** Glass thickness (max height) in px. */
  thickness: number
  /** Index of refraction. 1.5 ≈ glass, 1.33 ≈ water. */
  ior?: number
  /** Samples along the radius. 127 matches the 8-bit precision of a displacement map. */
  samples?: number
  /**
   * The smallest local scale the bezel may give the backdrop (1 + dd/ds across the radius). Steep
   * glass bends rays so hard that the image folds over near the rim (scale < 0): a mirrored band,
   * as in a crystal ball, with knots in the corners, which reads as a hollow, concave edge. The
   * profile is clamped from the flat top outward so the scale never drops below this, keeping the
   * physical curve wherever it does not fold. Default 0.25 (a smooth, up to 4× magnifying rim);
   * `-Infinity` gives the raw ray-traced profile.
   */
  minScale?: number
}

export interface RefractionProfile {
  /** Signed displacement in px for each sample (positive = toward the centre). */
  magnitudes: number[]
  /** max(|magnitudes|) — the px value that maps to channel 255 / 0. */
  maxDisplacement: number
  samples: number
}

/** Ray-trace one radius of the bezel. */
export function refractionProfile(options: RefractionOptions): RefractionProfile {
  const { surface = 'convex-squircle', bezel, thickness, ior = 1.5, samples = 127, minScale = 0.25 } = options
  const f = surfaceFunctions[surface]
  const eta = 1 / ior
  const delta = 0.001
  const magnitudes: number[] = []

  for (let i = 0; i < samples; i++) {
    const x = samples === 1 ? 0 : i / (samples - 1)
    const height = f(x) * thickness
    // Slope dh/dpx via central difference (clamped to the domain).
    const x1 = clamp(x - delta, 0, 1)
    const x2 = clamp(x + delta, 0, 1)
    const slope = ((f(x2) - f(x1)) / (x2 - x1)) * (thickness / Math.max(bezel, 1e-6))
    // Surface normal pointing up/out of the glass; +x is "toward the centre".
    const len = Math.hypot(slope, 1)
    const nx = -slope / len
    const ny = 1 / len
    // Incident ray straight down: i = (0, -1). cosθi = -n·i = ny.
    const cosI = ny
    const k = 1 - eta * eta * (1 - cosI * cosI)
    if (k < 0 || height <= 0) {
      magnitudes.push(0) // total internal reflection / no glass
      continue
    }
    const coef = eta * cosI - Math.sqrt(k)
    const rx = coef * nx // eta * 0 + coef * nx
    const ry = -eta + coef * ny
    if (ry >= 0) {
      magnitudes.push(0)
      continue
    }
    const travel = height / -ry
    magnitudes.push(rx * travel)
  }
  // No fold-over: walking outward from the flat top, the displacement may grow by at most
  // (1 − minScale) px per px, so every point still samples further in than its outer neighbour.
  if (samples > 1 && Number.isFinite(minScale)) {
    const cap = ((1 - minScale) * bezel) / (samples - 1)
    for (let i = samples - 2; i >= 0; i--) magnitudes[i] = Math.min(magnitudes[i]!, magnitudes[i + 1]! + cap)
  }

  const maxDisplacement = magnitudes.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  return { magnitudes, maxDisplacement, samples }
}

/**
 * The width of the band that bends on an iOS 26 glass surface, in px: three tenths of its shorter
 * side, at most 36 px (as Glisse measured the system's `glassEffect`). It grows with the glass —
 * Apple: larger glass is thicker, with more pronounced lensing — and stays a rim on large panels.
 */
export function bevelBand(width: number, height: number): number {
  return Math.max(0, Math.min(0.3 * Math.min(width, height), 36))
}

export interface SystemProfileOptions {
  /** Width of the band that bends, in px (see `bevelBand`). */
  bezel: number
  /**
   * How far in the rim reaches for what it shows, as a share of the band: at 1 (the system's), the
   * outermost pixel shows what lies a whole band further in. */
  bend?: number
  samples?: number
}

/**
 * The bend of the system's bevel (the curve Glisse ports from Apple's glass shader): a point a share
 * x into the band shows what lies `bend × bezel × (1 − √((2 − x)·x))` further in — the whole reach
 * on the edge, half of it about 1/8 of the way in, almost nothing past the middle. It is far stronger
 * at the rim than the ray-traced squircle at a moderate thickness, and it folds the outermost pixels
 * over on purpose: the backdrop squeezed and mirrored into a bright, liquid edge is what makes the
 * glass read as a thick, convex lens rather than a flat pane.
 */
export function systemProfile({ bezel, bend = 1, samples = 127 }: SystemProfileOptions): RefractionProfile {
  const reach = Math.max(0, bend) * Math.max(0, bezel)
  const magnitudes: number[] = []
  for (let i = 0; i < samples; i++) {
    const x = samples === 1 ? 0 : i / (samples - 1)
    magnitudes.push(reach * (1 - Math.sqrt(Math.max(0, (2 - x) * x))))
  }
  return { magnitudes, maxDisplacement: reach, samples }
}

/**
 * Corner radii in px, one per corner in CSS order: top-left, top-right, bottom-right, bottom-left
 * (physical corners, as `getComputedStyle` resolves logical ones for the writing direction). For a
 * shape whose corners differ: a split button's halves, a connected button group's ends.
 */
export type CornerRadii = readonly [number, number, number, number]

/** One radius for every corner, or one per corner (see `CornerRadii`). */
export type ShapeRadius = number | CornerRadii

/** The four radii of a `ShapeRadius`, each clamped to half the smaller side (as CSS draws them). */
export function cornerRadii(radius: ShapeRadius, width: number, height: number): CornerRadii {
  const max = Math.max(0, Math.min(width, height) / 2)
  const c = (r: number) => clamp(Number.isFinite(r) ? r : 0, 0, max)
  return typeof radius === 'number' ? [c(radius), c(radius), c(radius), c(radius)] : [c(radius[0]), c(radius[1]), c(radius[2]), c(radius[3])]
}

/** A stable text key for a `ShapeRadius` (map caches): a uniform shape keeps its plain number. */
export function radiusKey(radius: ShapeRadius): string {
  if (typeof radius === 'number') return String(radius)
  const [a, b, c, d] = radius
  return a === b && b === c && c === d ? String(a) : radius.join('/')
}

/** An SVG path of the rounded rectangle (per-corner radii), for an image mask of the shape. */
export function roundedRectPath(width: number, height: number, radius: ShapeRadius): string {
  const [tl, tr, br, bl] = cornerRadii(radius, width, height)
  const w = width
  const h = height
  const arc = (r: number, x: number, y: number) => (r > 0 ? `A${r} ${r} 0 0 1 ${x} ${y}` : `L${x} ${y}`)
  return `M${tl} 0H${w - tr}${arc(tr, w, tr)}V${h - br}${arc(br, w - br, h)}H${bl}${arc(bl, 0, h - bl)}V${tl}${arc(tl, tl, 0)}Z`
}

/** The radius clamped to the shape (half the smaller side); per corner only when the corners differ. */
export function clampShapeRadius(radius: ShapeRadius, width: number, height: number): ShapeRadius {
  const m = Math.max(0, Math.min(width, height) / 2)
  if (typeof radius === 'number') return clamp(radius, 0, m)
  const c = cornerRadii(radius, width, height)
  return c[0] === c[1] && c[1] === c[2] && c[2] === c[3] ? c[0] : c
}

/**
 * The shape radius from computed corner values in CSS order (`getComputedStyle`'s
 * `borderTopLeftRadius`, `…TopRight…`, `…BottomRight…`, `…BottomLeft…`): `8px`, `50%`, or
 * `8px 12px` (the horizontal radius is used). One number when all four agree.
 */
export function radiusFromCorners(corners: readonly (string | null | undefined)[], width: number, height: number): ShapeRadius {
  const px = (raw: string | null | undefined) => {
    const first = (raw ?? '').trim().split(/\s+/)[0] ?? ''
    const n = parseFloat(first)
    if (!Number.isFinite(n)) return 0
    return first.endsWith('%') ? (n / 100) * Math.min(width, height) : n
  }
  const [tl, tr, br, bl] = [px(corners[0]), px(corners[1]), px(corners[2]), px(corners[3])] as const
  return tl === tr && tr === br && br === bl ? tl : [tl, tr, br, bl]
}

/** A data-URL SVG of the shape (a rounded rect, or a path when the corners differ), for `mask-image`. */
export function shapeMaskUrl(width: number, height: number, radius: ShapeRadius): string | null {
  if (!(width >= 1 && height >= 1)) return null
  const r = clampShapeRadius(radius, width, height)
  const outline = typeof r === 'number' ? `<rect width="${width}" height="${height}" rx="${r}" ry="${r}"/>` : `<path d="${roundedRectPath(width, height, r)}"/>`
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${outline}</svg>`)}`
}

export interface MapOptions {
  width: number
  height: number
  /** Corner radius in px, or one per corner (clamped to half the smallest side). */
  radius: ShapeRadius
  bezel: number
  profile: RefractionProfile
  /**
   * The bend per axis, `[x, y]` (default `[1, 1]`): the rim's bend where it faces along x (the ends)
   * and along y (the top and bottom). A negative one turns that side concave (the rim reaches
   * outward), so `[1, -k]` is a saddle: convex at the ends, concave at the top and bottom
   * (`saddleAxes`). Between them the bend follows the rim's direction, `x·nx² + y·ny²`, and stays
   * along the normal: through each corner it passes smoothly from one to the other through zero,
   * never pushing sideways along the rim (scaling the two components on their own did, as strongly
   * as the bend itself, a smear round every corner). Each within ±1, as the map is normalised to the
   * profile's largest displacement.
   */
  axes?: readonly [number, number]
  /**
   * The composed per-axis lens factors, `[fx, fy]` (`axesContract`): how far the whole-surface lens
   * map contracts the backdrop along each axis, `1 + ax × (1 / zoom − 1)`. When present, the convex
   * side's rim pull is capped so the *composed* mapping — lens zoom, then bevel — never inverts:
   * walking outward the pull may grow by at most `f − FOLD_MIN_SCALE` px per px, so the rim keeps a
   * local scale of `FOLD_MIN_SCALE` (a 4:1 squeeze, as the ray-traced path's `minScale`) instead of
   * mirroring the backdrop across a band. Only a convex side needs this — a concave side reaches
   * outward and cannot fold. The system bevel folds the outermost pixels on purpose (the liquid
   * edge), but a saddle composes it with the lens zoom, and together they mirrored the whole band
   * across the crisp wallpaper past the bar's ends. Saddles pass this; every other map leaves it
   * out and stays byte-identical.
   */
  contract?: readonly [number, number]
  /**
   * How far around each corner the rim leans toward the across-axis bend, as the exponent `γ ≥ 1`
   * of the direction factor (saddles): the bend blends as `ax·dᵞ + ay·(1 − dᵞ)` instead of
   * `ax·d + ay·(1 − d)` (d = the share of the x bend). With mixed-sign axes the zero crossing
   * moves from the corner diagonal into the convex side; with the outward saddle's two convex axes
   * it leans the corners toward the across wrap. Equal gains make the blend uniform regardless of
   * γ. 1 or omitted is the direct crossing (§23's blend, byte-identical maps); `saddle-inverse`,
   * approved as-is, stays direct.
   */
  cornerOutward?: number
  /**
   * Per-rim bends (the glass lab): a bend at eight points round the rim, clockwise from the top —
   * `[T, TR, R, BR, B, BL, L, TL]` — each −1 … 1 (+ convex, − concave, 0 flat), interpolated
   * smoothly between neighbouring points. With `rimBends` the axis blend (`axes`) is replaced: the
   * rim pulls like a bend-1 convex everywhere, scaled by its point's bend (concave points scale to
   * negative — an outward reach). Composes with `contract` (the pull stays fold-capped, see §22).
   * Materials only (the outward reach needs the padded backdrop layer).
   */
  rimBends?: readonly number[]
  /**
   * Where the shape sits in the canvas (`[x, y]` px; the canvas is the shape grown by it
   * symmetrically): a padded canvas keeps the shape's geometry while the neutral margin gives the
   * displaced sampling somewhere to read (the layer's reach). The maps are drawn at the filter
   * region's origin so every feImage covers the region — a Chromium quirk drops a multi-image
   * chain's displacement when its feImages do not.
   */
  offset?: readonly [number, number]
}

/** The profile at a fractional position in the bezel (0 = outer edge … 1 = flat top), linearly
 * interpolated: rounding to the nearest sample steps the rim in visible rings on wide bezels. */
function profileAt(profile: RefractionProfile, t: number): number {
  const last = profile.samples - 1
  const x = clamp(t, 0, 1) * last
  const i = Math.floor(x)
  const a = profile.magnitudes[i] ?? 0
  const b = profile.magnitudes[Math.min(last, i + 1)] ?? a
  return a + (b - a) * (x - i)
}

/** The smallest local scale a guarded rim may keep (`MapOptions.contract`), as the ray-traced path's
 * `minScale`: below it the rim mirrors the backdrop instead of squeezing it. */
export const FOLD_MIN_SCALE = 0.25

/**
 * A convex side's rim pull with the fold cap applied: walked outward from the flat top, the pull may
 * grow by at most `f − FOLD_MIN_SCALE` px per px, so composed with a lens map that contracts the
 * backdrop at `f` the sampled position keeps moving inward (local scale ≥ `FOLD_MIN_SCALE`) instead
 * of inverting and mirroring a band. The cap only ever lowers the pull towards the rim (the raw
 * system bevel falls ~11 px per px in its first pixel, far past any budget), keeping the mid-band
 * byte-equal to the raw profile. Quarter-px table, read linearly; `axis` is the side's signed bend
 * (positive — a concave side reaches outward and cannot fold).
 */
function cappedPull(profile: RefractionProfile, bezel: number, axis: number, f: number, gain: ((inset: number) => number) | undefined): (inset: number) => number {
  const step = 0.25
  const n = Math.ceil(bezel / step)
  const rate = Math.max(0.05, f - FOLD_MIN_SCALE) * step
  const tab = new Float64Array(n + 1)
  const raw = (t: number) => profileAt(profile, t / bezel) * (gain ? gain(Math.min(t, bezel)) : 1) * axis
  tab[n] = raw(n * step)
  for (let i = n - 1; i >= 0; i--) tab[i] = Math.min(raw(i * step), tab[i + 1]! + rate)
  return (t: number) => {
    const x = clamp(t, 0, bezel) / step
    const i = Math.floor(x)
    const a = tab[i]!
    const b = tab[Math.min(i + 1, n)]!
    return a + (b - a) * (x - i)
  }
}

/**
 * The direction the rim bends at a point: the outward normal of the shape with its corners rounded to
 * at least `soft` px. With the true normal, a corner tighter than the bezel flips from the side's
 * normal to the top's along the diagonal, which prints a seam (an X) through the rim of every corner;
 * the softened normal turns smoothly across it. The distance (and so the profile) stays the true one.
 */
function softNormal(px: number, py: number, w: number, h: number, radius: ShapeRadius, soft: number) {
  if (typeof radius === 'number') return roundedRectBorder(px, py, w, h, Math.max(radius, soft))
  const [tl, tr, br, bl] = cornerRadii(radius, w, h)
  return roundedRectBorder(px, py, w, h, [Math.max(tl, soft), Math.max(tr, soft), Math.max(br, soft), Math.max(bl, soft)])
}

/** Paint one map. `gain(inset)` scales the displacement per pixel; `norm` is the px value that maps
 * to a full channel (shared by maps that are meant to be used with one filter scale). */
/** The rim's eight bend points, in degrees clockwise from the top: T, TR, R, BR, B, BL, L, TL. */
const RIM_POINTS = [0, 45, 90, 135, 180, 225, 270, 315] as const

/**
 * The interpolated bend at a rim point (given its unit normal, nx² + ny² = 1): each control governs
 * the 45° span from its angle to the next point's, handed over with a smootherstep so neighbouring
 * bends meet without a kink (the lab's dials read smooth round the rim).
 */
function rimBendAt(bends: readonly number[], nx: number, ny: number): number {
  const deg = (Math.atan2(ny, nx) * 180) / Math.PI
  const a = (deg + 450) % 360 // 0 = the top's outward normal (screen y points down)
  const k = a / 45
  const i = Math.floor(k) % 8
  const t = k - Math.floor(k)
  const s = t * t * t * (t * (t * 6 - 15) + 10)
  const lo = bends[i] ?? 0
  const hi = bends[(i + 1) % 8] ?? 0
  return lo + (hi - lo) * s
}

function paintMap({ width, height, radius, bezel, profile, axes, contract, cornerOutward, rimBends, offset }: MapOptions, norm: number, gain?: (inset: number) => number): Uint8ClampedArray {
  const [ax, ay] = axes ?? [1, 1]
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  // The shape's box inside the (padded) canvas: the offset shifts every border query, the canvas
  // margins stay neutral (see MapOptions.offset).
  const ox = Math.max(0, Math.round(offset?.[0] ?? 0))
  const oy = Math.max(0, Math.round(offset?.[1] ?? 0))
  const sw = Math.max(1, w - 2 * ox)
  const sh = Math.max(1, h - 2 * oy)
  const data = new Uint8ClampedArray(w * h * 4)
  const max = norm || 1
  // The fold guard (saddles): the convex sides' pull, capped so lens zoom + bevel never invert
  // (see MapOptions.contract). Concave sides reach outward and cannot fold; they stay raw.
  const pullX = contract && ax > 0 ? cappedPull(profile, bezel, ax, contract[0], gain) : null
  const pullY = contract && ay > 0 ? cappedPull(profile, bezel, ay, contract[1], gain) : null
  // The outward corner (saddles that pass `cornerOutward`): the bend blends over dᵞ, leaning the
  // corners toward the across bend (with mixed-sign axes the zero crossing moves into the convex
  // side). A unit normal keeps nx² + ny² = 1; γ 1 is the direct blend `ax·nx² + ay·ny²` untouched.
  const gamma = cornerOutward && cornerOutward > 1 ? Math.min(4, cornerOutward) : 1
  // Per-rim bends (the glass lab): the unit-bend pull — fold-capped against the most conservative
  // axis factor when the contract is known, raw otherwise — then scaled by the point's bend (a
  // bend ≤ 1 keeps the composed rate within the cap). Concave points scale to negative — an
  // outward reach, which cannot fold.
  const rimUnit = rimBends
    ? contract
      ? cappedPull(profile, bezel, 1, Math.min(contract[0], contract[1]), gain)
      : (t: number) => profileAt(profile, clamp(t, 0, bezel) / bezel) * (gain ? gain(Math.min(t, bezel)) : 1)
    : null
  const rimBend: ((nx: number, ny: number) => number) | null = rimBends
    ? (nx, ny) => rimBendAt(rimBends, nx, ny)
    : null
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4
      const { inset } = roundedRectBorder(px + 0.5 - ox, py + 0.5 - oy, sw, sh, radius)
      let vx = 0
      let vy = 0
      if (inset >= 0 && inset < bezel) {
        const { nx, ny } = softNormal(px + 0.5 - ox, py + 0.5 - oy, sw, sh, radius, bezel)
        // Convex glass keeps its rays inside: the rim shows what lies further in (the inward normal).
        // Per axis (a saddle): the bend blends with the rim's direction, always along the normal; a
        // guarded convex side reads its capped pull instead of the raw profile.
        const d = nx * nx
        const dp = gamma === 1 ? d : d ** gamma
        const wx = dp
        const wy = 1 - dp
        const g = gain ? gain(inset) : 1
        const raw = profileAt(profile, inset / bezel)
        // Per-rim bends: the unit pull scaled by the point's interpolated bend (see rimUnit).
        const m = rimUnit && rimBend
          ? (rimUnit(inset) * rimBend(nx, ny)) / max
          : (pullX || pullY
            ? (pullX ? pullX(inset) * wx : raw * g * ax * wx) + (pullY ? pullY(inset) * wy : raw * g * ay * wy)
            : raw * g * (ax * wx + ay * wy)) / max
        vx = -nx * m
        vy = -ny * m
      }
      data[i] = 128 + vx * 127
      data[i + 1] = 128 + vy * 127
      data[i + 2] = 128
      data[i + 3] = 255
    }
  }
  return data
}

export interface DisplacementMap {
  width: number
  height: number
  /** RGBA pixels: R = x displacement, G = y displacement, 128 = neutral. */
  data: Uint8ClampedArray
  /**
   * Value for `<feDisplacementMap scale>`. The SVG spec shifts by `scale × (C − 0.5)`,
   * so a channel at 255 moves by scale/2 — hence 2 × maxDisplacement for physical accuracy.
   */
  scale: number
}

interface BorderSample {
  /** Distance from the edge toward the inside (px). Negative = outside the shape. */
  inset: number
  /** Unit outward normal of the nearest border point. */
  nx: number
  ny: number
}

/**
 * Signed-distance query for a rounded rectangle centred in the map. With per-corner radii each
 * quadrant is measured against its own corner (the quadrant's sides are straight up to that corner),
 * so a shape with a round end and a tight end gets its rim, light and bend along its real outline.
 */
export function roundedRectBorder(px: number, py: number, width: number, height: number, radius: ShapeRadius): BorderSample {
  const hw = width / 2
  const hh = height / 2
  const x = px - hw
  const y = py - hh
  let r: number
  if (typeof radius === 'number') r = clamp(radius, 0, Math.min(hw, hh))
  else {
    const [tl, tr, br, bl] = cornerRadii(radius, width, height)
    r = y < 0 ? (x < 0 ? tl : tr) : x < 0 ? bl : br
  }
  const qx = Math.abs(x) - (hw - r)
  const qy = Math.abs(y) - (hh - r)
  const ox = Math.max(qx, 0)
  const oy = Math.max(qy, 0)
  const sd = Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r
  const sx = x < 0 ? -1 : 1
  const sy = y < 0 ? -1 : 1
  let nx: number
  let ny: number
  if (qx > 0 && qy > 0) {
    const l = Math.hypot(qx, qy)
    nx = (qx / l) * sx
    ny = (qy / l) * sy
  } else if (qx > qy) {
    nx = sx
    ny = 0
  } else {
    nx = 0
    ny = sy
  }
  return { inset: -sd, nx, ny }
}

/** Paint the 2-D displacement map for a rounded rectangle. */
export function createDisplacementMap(options: MapOptions): DisplacementMap {
  const w = Math.max(1, Math.round(options.width))
  const h = Math.max(1, Math.round(options.height))
  return { width: w, height: h, data: paintMap(options, options.profile.maxDisplacement), scale: 2 * options.profile.maxDisplacement }
}

export interface DispersionOptions extends MapOptions {
  /** How much more red (and less blue) refracts than green at the very rim, 0 … 1. */
  amount: number
  /** Width in px of the outer band that disperses (fades to none at its inner side). Default bezel / 3. */
  band?: number
}

export interface DispersionMaps {
  width: number
  height: number
  /** One map per channel, all for the same `scale`. */
  r: Uint8ClampedArray
  g: Uint8ClampedArray
  b: Uint8ClampedArray
  scale: number
}

/**
 * Per-channel displacement maps for chromatic dispersion. Real glass bends blue more than red; on
 * iOS 26 the split is ≈2.7 pt at the rim of the tab bar's bubble and gone ~14 pt in, so content
 * crossing the edge fringes while the middle stays sharp. Here red gets `1 + amount` of the
 * displacement at the edge and blue `1 − amount`, easing back to green's (the plain map's) across
 * `band`. Use the three maps with one `<feDisplacementMap>` each and recombine the channels.
 */
export function createDispersionMaps(options: DispersionOptions): DispersionMaps {
  const w = Math.max(1, Math.round(options.width))
  const h = Math.max(1, Math.round(options.height))
  const amount = clamp(options.amount, 0, 1)
  const band = Math.max(1e-6, options.band ?? options.bezel / 3)
  const norm = options.profile.maxDisplacement * (1 + amount)
  const weight = (inset: number) => {
    const u = clamp(inset / band, 0, 1)
    return 1 - u * u * (3 - 2 * u) // 1 at the edge → 0 at the band's inner side, smoothly
  }
  return {
    width: w,
    height: h,
    r: paintMap(options, norm, (inset) => 1 + amount * weight(inset)),
    g: paintMap(options, norm),
    b: paintMap(options, norm, (inset) => 1 - amount * weight(inset)),
    scale: 2 * norm,
  }
}

export interface EdgeMaskOptions {
  width: number
  height: number
  radius: ShapeRadius
  /** Softness in px (≈ the standard deviation of a blur of the outline). */
  feather: number
}

/** Standard normal CDF (Abramowitz–Stegun 7.1.26 erf, error < 1.5e-7). */
function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2
  const t = 1 / (1 + 0.3275911 * x)
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2
}

/**
 * A feathered alpha mask of the rounded rectangle, for `mask-image` on glass whose outline should
 * read soft. It equals the outline, inset by 1.3 × feather and blurred by `feather`: about 10 %
 * opaque on the edge, 50 % at 1.3 × feather in, 90 % at 2.6 × feather. (A plain border-radius cuts
 * the refracted backdrop off in one pixel, which reads as a hard ring on a moving lens.)
 */
export function createEdgeMask({ width, height, radius, feather }: EdgeMaskOptions): Uint8ClampedArray {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const data = new Uint8ClampedArray(w * h * 4)
  const f = Math.max(1e-6, feather)
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4
      const { inset } = roundedRectBorder(px + 0.5, py + 0.5, w, h, radius)
      data[i] = 255
      data[i + 1] = 255
      data[i + 2] = 255
      data[i + 3] = Math.round(normalCdf((inset - 1.3 * f) / f) * 255)
    }
  }
  return data
}

export interface SpecularOptions {
  width: number
  height: number
  radius: ShapeRadius
  bezel: number
  /** Light direction in degrees (0 = from the right, -90 = from the top). Default -60. */
  angle?: number
  /** 0 … 1 peak opacity. */
  intensity?: number
  /**
   * Fade the outermost `soften` px in, so the highlight peaks just inside the edge rather than on
   * the clipped edge pixel (a hard white line). Use with a feathered outline. Default 0.
   */
  soften?: number
}

/** Rim-light specular highlight: bright where the bezel faces the light (both sides). */
export function createSpecularMap({ width, height, radius, bezel, angle = -60, intensity = 1, soften = 0 }: SpecularOptions): Uint8ClampedArray {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const data = new Uint8ClampedArray(w * h * 4)
  const a = (angle * Math.PI) / 180
  const lx = Math.cos(a)
  const ly = Math.sin(a)
  const rim = Math.max(1, bezel * 0.5)
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4
      const { inset, nx, ny } = roundedRectBorder(px + 0.5, py + 0.5, w, h, radius)
      let alpha = 0
      if (inset >= 0 && inset < rim) {
        const facing = Math.abs(nx * lx + ny * ly)
        const falloff = (1 - inset / rim) ** 2
        const fadeIn = soften > 0 ? Math.min(1, (inset + 0.5) / (soften + 0.5)) : 1
        alpha = facing ** 2 * falloff * fadeIn * intensity
      }
      data[i] = 255
      data[i + 1] = 255
      data[i + 2] = 255
      data[i + 3] = alpha * 255
    }
  }
  return data
}

export interface RimLightOptions {
  width: number
  height: number
  radius: ShapeRadius
  /** Width of the band that bends, in px: the light turns round the corners as the bend does (with corners at least this round). */
  bezel: number
  /** Direction the key light comes from, in degrees (0 = from the right, −90 = from the top). Default −135: the upper left. */
  angle?: number
  /** Strength of the echo on the opposite rim (the key light leaving through the far side), 0 … 1. Default 0.6. */
  fill?: number
  /** How lit the rim is where it faces neither light, 0 … 1. Default 0.3. */
  ambient?: number
  /** Width in px of the line on the edge. Default 1.5. */
  line?: number
  /** Width in px of the soft glow inside the line. Default max(1.5, 7 % of the shorter side). */
  glow?: number
  /** Where the line peaks, in px from the edge (for a feathered outline). Default 0: on the edge. */
  hairlineAt?: number
  /**
   * Map pixels per px (the device pixel ratio, say). The geometry stays in px; a finer map keeps the
   * line crisp on dense screens, where a 1× map stretched over the glass smears it to a grey band.
   * The map is `round(width × resolution)` × `round(height × resolution)`. Default 1.
   */
  resolution?: number
}

/**
 * The rim light of iOS 26 glass, as the system's key and fill highlights draw it: white, with the
 * alpha of how lit each pixel is, to be laid *over* the glass's tint (`shown × (1 − lit) + lit`).
 *
 * A fine line along the edge and a soft glow inside it, brightest where the rim faces the key light
 * (the upper left) and, less, its echo from the opposite side; the rim between is lit at `ambient`:
 *
 *     lit = (ambient + (1 − ambient) · max(key, fill · echo)) · max(line², 0.45 · glow²)
 *
 * with `line` and `glow` falling linearly from the edge over their widths. The direction is the way
 * in from the rim turned smoothly round each corner (a corner at least `bezel` round), so the light
 * sweeps round a corner instead of jumping at its diagonal.
 */
export function createRimLightMap({ width, height, radius, bezel, angle = -135, fill = 0.6, ambient = 0.3, line = 1.5, glow, hairlineAt = 0, resolution = 1 }: RimLightOptions): Uint8ClampedArray {
  const res = Math.max(0.25, resolution)
  const w = Math.max(1, Math.round(width * res))
  const h = Math.max(1, Math.round(height * res))
  const data = new Uint8ClampedArray(w * h * 4)
  // Sample positions in px (the shape's own units).
  const sw = w / res
  const sh = h / res
  const a = (angle * Math.PI) / 180
  const lx = Math.cos(a)
  const ly = Math.sin(a)
  const lineW = Math.max(0.25, line)
  const glowW = Math.max(lineW, glow ?? Math.max(1.5, 0.07 * Math.min(sw, sh)))
  const amb = clamp(ambient, 0, 1)
  const echo = clamp(fill, 0, 1)
  const reach = Math.max(glowW, lineW + hairlineAt) + 1
  // White everywhere: only the alpha carries the light (premultiplied, white survives exactly).
  for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = 255
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const x = (px + 0.5) / res
      const y = (py + 0.5) / res
      const { inset } = roundedRectBorder(x, y, sw, sh, radius)
      // Antialiased outline: half a map pixel either side of the edge.
      const cover = clamp((inset + 0.5 / res) * res, 0, 1)
      if (cover <= 0 || inset > reach) continue
      const { nx, ny } = softNormal(x, y, sw, sh, radius, bezel)
      const facing = nx * lx + ny * ly
      const key = Math.max(0, facing)
      const back = Math.max(0, -facing)
      const strength = amb + (1 - amb) * Math.max(key, echo * back)
      const depth = Math.max(0, inset)
      const l = clamp(1 - Math.abs(depth - hairlineAt) / lineW, 0, 1)
      const g = clamp(1 - depth / glowW, 0, 1)
      const lit = strength * Math.max(l * l, 0.45 * g * g) * cover
      data[(py * w + px) * 4 + 3] = Math.round(clamp(lit, 0, 1) * 255)
    }
  }
  return data
}
