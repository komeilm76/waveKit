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
 */
import { clamp, smootherstep } from '../utils/math.ts'

export type GlassSurface = 'convex-circle' | 'convex-squircle' | 'concave' | 'lip'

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

export interface MapOptions {
  width: number
  height: number
  /** Corner radius in px (clamped to half the smallest side). */
  radius: number
  bezel: number
  profile: RefractionProfile
  /**
   * Which way the rim samples. `inward` (default, kube.io): toward the centre, so the rim magnifies
   * what lies under the glass — a lifted drop, a magnifier. `outward`: away from the centre, so the
   * rim gathers the backdrop just *outside* the edge and squeezes it in (iOS 26 bars, buttons and
   * panels: content approaching the glass bends into its rim before it reaches it, and the glass
   * reads as adhering to its surroundings rather than as a cut-out). Outward sampling never folds
   * over (the profile is made non-increasing from the edge in), but it reads pixels up to
   * `maxDisplacement` beyond the shape: apply it to a backdrop layer that much larger than the
   * shape, with the map placed at that offset (see WGlass).
   */
  direction?: 'inward' | 'outward'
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

/**
 * The profile for outward sampling: non-increasing from the edge in. The ray-traced profile is 0 on
 * the very edge (the surface is vertical there) and peaks a pixel or two in; sampled outward, that
 * rise would fold a mirrored sliver into the outermost pixels. Its running maximum from the flat top
 * outward keeps the peak on the edge, so the sample point moves strictly outward with the pixel.
 */
export function outwardProfile(profile: RefractionProfile): RefractionProfile {
  const magnitudes = profile.magnitudes.slice()
  for (let i = magnitudes.length - 2; i >= 0; i--) magnitudes[i] = Math.max(magnitudes[i]!, magnitudes[i + 1]!)
  return { ...profile, magnitudes }
}

/**
 * The direction the rim bends at a point: the outward normal of the shape with its corners rounded to
 * at least `soft` px. With the true normal, a corner tighter than the bezel flips from the side's
 * normal to the top's along the diagonal, which prints a seam (an X) through the rim of every corner;
 * the softened normal turns smoothly across it. The distance (and so the profile) stays the true one.
 */
function softNormal(px: number, py: number, w: number, h: number, radius: number, soft: number) {
  return roundedRectBorder(px, py, w, h, Math.max(radius, soft))
}

/** Paint one map. `gain(inset)` scales the displacement per pixel; `norm` is the px value that maps
 * to a full channel (shared by maps that are meant to be used with one filter scale). */
function paintMap({ width, height, radius, bezel, profile, direction = 'inward' }: MapOptions, norm: number, gain?: (inset: number) => number): Uint8ClampedArray {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const data = new Uint8ClampedArray(w * h * 4)
  const max = norm || 1
  const outward = direction === 'outward'
  const prof = outward ? outwardProfile(profile) : profile
  // Inward: sample toward the centre (the inward normal); outward: away from it.
  const sign = outward ? 1 : -1
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4
      const { inset } = roundedRectBorder(px + 0.5, py + 0.5, w, h, radius)
      let vx = 0
      let vy = 0
      if (inset >= 0 && inset < bezel) {
        const { nx, ny } = softNormal(px + 0.5, py + 0.5, w, h, radius, bezel)
        const m = (profileAt(prof, inset / bezel) * (gain ? gain(inset) : 1)) / max
        vx = sign * nx * m
        vy = sign * ny * m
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

/** Signed-distance query for a rounded rectangle centred in the map. */
export function roundedRectBorder(px: number, py: number, width: number, height: number, radius: number): BorderSample {
  const hw = width / 2
  const hh = height / 2
  const r = clamp(radius, 0, Math.min(hw, hh))
  const x = px - hw
  const y = py - hh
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
  radius: number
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
  radius: number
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
  radius: number
  bezel: number
  /** Direction the key light comes from, in degrees (0 = from the right, -90 = from the top). Default -125: above, a little to the left. */
  angle?: number
  /** Strength of the fill on the side facing away from the key light, 0 … 1. Default 0.45. */
  fill?: number
  /** Width in px of the glow band inside the edge. Default min(bezel × 0.6, 10). */
  band?: number
  /** Where the hairline peaks, in px from the edge. Default 0.75 (the first full pixel in). */
  hairlineAt?: number
  /**
   * Map pixels per px (the device pixel ratio, say). The geometry stays in px; a finer map keeps the
   * hairline crisp on dense screens, where a 1× map stretched over the glass smears it to a grey line.
   * The map is `round(width × resolution)` × `round(height × resolution)`. Default 1.
   */
  resolution?: number
}

/**
 * The rim light of iOS 26 glass, as two masks in one opaque map (alpha 255 everywhere, so the 8-bit
 * values survive the canvas' premultiplication):
 *
 * - **R — glow**: a band a few px wide just inside the edge, where the bezel catches the light. It is
 *   meant to lift the refracted backdrop toward white (a lighter version of the colour behind the
 *   rim), never to paint flat white: on iOS the highlight takes the hue of what it sits over.
 * - **G — hairline**: a ~1.5 px Fresnel line on the edge, present all round (it is what separates the
 *   glass from its backdrop, without a dark border or a ring) and brighter where it faces the light.
 *
 * Both are asymmetric: a key lobe on the side facing `angle` and a dimmer fill lobe on the opposite
 * side (light that crossed the glass and leaves through the far rim), fading out along the sides
 * between. Directions come from the softened normal, so tight corners turn smoothly; the bands are
 * gated to the rim, never spread across the face (a broad lobe reads as haze).
 */
export function createRimLightMap({ width, height, radius, bezel, angle = -125, fill = 0.45, band, hairlineAt = 0.75, resolution = 1 }: RimLightOptions): Uint8ClampedArray {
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
  const glowBand = Math.max(1, band ?? Math.min(bezel * 0.6, 10))
  const f = clamp(fill, 0, 1)
  const soft = Math.max(glowBand * 2, 6)
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4
      const x = (px + 0.5) / res
      const y = (py + 0.5) / res
      const { inset } = roundedRectBorder(x, y, sw, sh, radius)
      let glow = 0
      let line = 0
      if (inset >= 0 && inset < glowBand + 2) {
        const { nx, ny } = softNormal(x, y, sw, sh, radius, soft)
        const d = nx * lx + ny * ly
        // Lobes: wide (exponent 1.5) so they fade around the corners rather than stop at them.
        const key = Math.max(0, d) ** 1.5
        const back = Math.max(0, -d) ** 1.5 * f
        if (inset < glowBand) glow = (1 - inset / glowBand) ** 1.6 * (key + back * 0.8)
        const z = (inset - hairlineAt) / 0.6
        line = Math.exp(-0.5 * z * z) * (0.32 + 0.68 * key + 0.55 * back)
      }
      data[i] = Math.round(clamp(glow, 0, 1) * 255)
      data[i + 1] = Math.round(clamp(line, 0, 1) * 255)
      data[i + 2] = 0
      data[i + 3] = 255
    }
  }
  return data
}
