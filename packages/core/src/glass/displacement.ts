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
export function createDisplacementMap({ width, height, radius, bezel, profile }: MapOptions): DisplacementMap {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const data = new Uint8ClampedArray(w * h * 4)
  const max = profile.maxDisplacement || 1
  const last = profile.samples - 1

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4
      const { inset, nx, ny } = roundedRectBorder(px + 0.5, py + 0.5, w, h, radius)
      let vx = 0
      let vy = 0
      if (inset >= 0 && inset < bezel) {
        const m = (profile.magnitudes[Math.round((inset / bezel) * last)] ?? 0) / max
        // Displacement samples *toward the centre*: the inward normal.
        vx = -nx * m
        vy = -ny * m
      }
      data[i] = 128 + vx * 127
      data[i + 1] = 128 + vy * 127
      data[i + 2] = 128
      data[i + 3] = 255
    }
  }
  return { width: w, height: h, data, scale: 2 * profile.maxDisplacement }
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
}

/** Rim-light specular highlight: bright where the bezel faces the light (both sides). */
export function createSpecularMap({ width, height, radius, bezel, angle = -60, intensity = 1 }: SpecularOptions): Uint8ClampedArray {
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
        alpha = facing ** 2 * falloff * intensity
      }
      data[i] = 255
      data[i + 1] = 255
      data[i + 2] = 255
      data[i + 3] = alpha * 255
    }
  }
  return data
}
