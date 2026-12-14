/**
 * Glass materials — named, practical settings for a Liquid Glass surface instead of raw numbers.
 *
 * A material is a preset (`'regular'`, `'clear'`, `'frosted'`, `'satin'`, `'crystal'`) or an object
 * of named settings, optionally on top of a preset:
 *
 *   { preset: 'clear', curvature: 'concave', finish: 'matte' }
 *
 * | Setting      | Values                                  | What it changes |
 * | ------------ | --------------------------------------- | --------------- |
 * | `finish`     | `glossy` · `satin` · `matte`            | Highlights: a sharp rim line and a broad sheen (glossy) … a soft, diffuse glow and a fine grain (matte); the backdrop's vibrancy |
 * | `curvature`  | `convex` · `flat` · `concave`           | Convex: the rim pulls the backdrop in from further inside and the surface magnifies. Concave: the rim reaches outside the glass and the surface minifies. Flat: no lensing |
 * | `thickness`  | `thin` · `regular` · `thick`            | How strong the lensing is and how deep the shadow (Apple: larger, thicker glass bends more) |
 * | `frost`      | `none` · `light` · `medium` · `heavy`   | The blur of the backdrop |
 * | `clarity`    | `clear` · `regular` · `dense`           | How much tint lies over the backdrop |
 * | `dispersion` | `none` · `subtle` · `prism`             | The red/blue split where the backdrop crosses the rim |
 *
 * `resolveGlassMaterial` turns a material into `GlassOptics`: plain numbers that all interpolate, so
 * one material can morph into another (`mixGlassOptics`, `animateGlassOptics`). Curvature is a
 * signed bend on one shared displacement map, so convex → flat → concave needs no new map.
 */
import { cubicBezier } from '../motion/easing.ts'
import { clamp } from '../utils/math.ts'

export type GlassFinish = 'glossy' | 'satin' | 'matte'
export type GlassCurvature = 'convex' | 'flat' | 'concave'
export type GlassThickness = 'thin' | 'regular' | 'thick'
export type GlassFrost = 'none' | 'light' | 'medium' | 'heavy'
export type GlassClarity = 'clear' | 'regular' | 'dense'
export type GlassDispersion = 'none' | 'subtle' | 'prism'
export type GlassPreset = 'regular' | 'clear' | 'frosted' | 'satin' | 'crystal'

/** Every setting of a material, resolved. */
export interface GlassMaterialSpec {
  finish: GlassFinish
  curvature: GlassCurvature
  thickness: GlassThickness
  frost: GlassFrost
  clarity: GlassClarity
  dispersion: GlassDispersion
}

/** Named settings, each optional, on top of `preset` (default `'regular'`). */
export interface GlassMaterial extends Partial<GlassMaterialSpec> {
  preset?: GlassPreset
}

/** A preset name, or named settings. */
export type GlassMaterialInput = GlassPreset | GlassMaterial

export const glassPresets: Readonly<Record<GlassPreset, Readonly<GlassMaterialSpec>>> = {
  /** iOS 26 Regular: legible over anything, a lightly frosted, glossy convex lens. */
  regular: { finish: 'glossy', curvature: 'convex', thickness: 'regular', frost: 'medium', clarity: 'regular', dispersion: 'none' },
  /** iOS 26 Clear: for glass over media, the backdrop shows through, lensed and faintly split at the rim. */
  clear: { finish: 'glossy', curvature: 'convex', thickness: 'regular', frost: 'light', clarity: 'clear', dispersion: 'subtle' },
  /** Etched glass: heavily frosted, diffuse light, a fine grain, a gentle rim. */
  frosted: { finish: 'matte', curvature: 'convex', thickness: 'thin', frost: 'heavy', clarity: 'regular', dispersion: 'none' },
  /** Between the two: softened highlights over a light frost. */
  satin: { finish: 'satin', curvature: 'convex', thickness: 'regular', frost: 'light', clarity: 'regular', dispersion: 'none' },
  /** A thick, polished lens: no frost, strong magnification and a prismatic rim. */
  crystal: { finish: 'glossy', curvature: 'convex', thickness: 'thick', frost: 'none', clarity: 'clear', dispersion: 'prism' },
}

const OPTIONS: { [K in keyof GlassMaterialSpec]: readonly GlassMaterialSpec[K][] } = {
  finish: ['glossy', 'satin', 'matte'],
  curvature: ['convex', 'flat', 'concave'],
  thickness: ['thin', 'regular', 'thick'],
  frost: ['none', 'light', 'medium', 'heavy'],
  clarity: ['clear', 'regular', 'dense'],
  dispersion: ['none', 'subtle', 'prism'],
}
/** The values each setting accepts (for docs, controls and validation). */
export const glassMaterialOptions: Readonly<typeof OPTIONS> = OPTIONS

/** The numbers behind a material. Every field interpolates linearly. */
export interface GlassOptics {
  /** How far the rim reaches, as a share of the bevel band: positive = in (convex), negative = out (concave). */
  bend: number
  /** The whole surface as a lens: above 1 magnifies (convex), below 1 minifies (concave). */
  zoom: number
  /** Backdrop blur in px. */
  blur: number
  /** Backdrop saturation (1 = unchanged). */
  saturate: number
  /** Rim light opacity, 0 … 1. */
  rim: number
  /** The broad glossy reflection across the upper surface, 0 … 1. */
  sheen: number
  /** The matte grain and its diffuse inner glow, 0 … 1. */
  grain: number
}

export interface ResolvedGlassMaterial {
  spec: GlassMaterialSpec
  optics: GlassOptics
  /** Dispersion amount for `createDispersionMaps` (0 = none: a single map). */
  dispersion: number
}

/** Lensing strength per thickness (Apple: thicker glass, more pronounced lensing). */
const THICKNESS = { thin: 0.65, regular: 1, thick: 1.35 } as const
/** Backdrop blur per frost, px (Glisse's measured values: clear 0.5, default 3, regular 16). */
const FROST = { none: 0.5, light: 3, medium: 7, heavy: 16 } as const
const FINISH = {
  glossy: { saturate: 1.7, rim: 1, sheen: 1, grain: 0 },
  satin: { saturate: 1.45, rim: 0.7, sheen: 0.45, grain: 0.35 },
  matte: { saturate: 1.2, rim: 0.4, sheen: 0, grain: 1 },
} as const
const DISPERSION = { none: 0, subtle: 0.3, prism: 0.75 } as const
/** Concave glass reaches outward a little less far than convex reaches in: further, the rim smears. */
/** The saddle's concave axis reaches outward by this share of the convex reach (as a concave material does). */
export const CONCAVE_REACH = 0.85
/**
 * The saddle's convex-axis gain. The convex side bends inward, and an inward bend shows the rim what
 * lies further in — over text it duplicates the glyphs near the edge into the rim band (measured on
 * the tabs bubble: a smeared clone of the neighbouring label at each end). The concave side bends
 * outward, which only reveals what is beyond the rim, so it carries the stronger gain. Swept on the
 * tabs bubble over a photo wallpaper: 0.5 reads barely as a saddle, 1.0 duplicates the glyphs, and
 * 0.75 keeps a readable inward bend without duplication (liquid-glass.md §25).
 */
export const SADDLE_CONVEX = 0.75
/**
 * The saddle's across-axis gain, with the same convex optics as the along axis. The user's spec
 * (third pass, with iOS 26 Beta 5/6 screenshots): the bar's edge lines must *wrap outward* around
 * the bubble's top, bottom and corners. That wrap needs the across rim to sample inward — convex
 * optics: a convex across rim pushes the edge lines away from the centre (measured: a line at
 * source y 10 displays at y ≈ 7.5, above itself), while a concave one pulls outside content in and
 * bends the lines toward the centre (the same line displays at y ≈ 11) — the pinch the user
 * rejected. 0.75 matches `saddle-inverse`'s across rim, whose refraction scale the user approved.
 * `saddle` builds its maps from `saddleAxesOutward`; `saddle-inverse` keeps `saddleAxes`.
 */
export const SADDLE_ACROSS = 0.75
/**
 * How far around each corner the saddle's rim keeps reaching outward: the exponent `γ` of the
 * direction factor in the bend blend (`MapOptions.cornerOutward`). The user's spec for `saddle`:
 * the corners — top-left, top-right, bottom-left, bottom-right — curve *outward*, easing gradually
 * from the convex side's inward pull through flat into the concave side's outward reach, instead of
 * crossing directly at the diagonal. At γ 2 the crossing sits at d ≈ 0.73, so the whole corner arc
 * reaches outward. `saddle` passes it; `saddle-inverse`, approved as-is, keeps the direct crossing.
 */
export const SADDLE_CORNER_OUTWARD = 2
/** Zoom per unit of thickness: convex magnifies, concave minifies. */
const MAGNIFY = 0.05
const MINIFY = 0.06
/** The furthest the surface may minify (for padding the refraction layer). */
export const GLASS_MIN_ZOOM = 1 - MINIFY * THICKNESS.thick
/** The furthest a concave rim may reach outward, in bands. */
export const GLASS_MAX_OUTWARD = CONCAVE_REACH * THICKNESS.thick

function pick<K extends keyof GlassMaterialSpec>(key: K, value: unknown, fallback: GlassMaterialSpec[K]): GlassMaterialSpec[K] {
  return (OPTIONS[key] as readonly unknown[]).includes(value) ? (value as GlassMaterialSpec[K]) : fallback
}

/** Every setting of a material, filled in from its preset (unknown values fall back to the preset's). */
export function resolveGlassSpec(input: GlassMaterialInput = 'regular'): GlassMaterialSpec {
  const m: GlassMaterial = typeof input === 'string' ? { preset: input } : (input ?? {})
  const base = glassPresets[m.preset && m.preset in glassPresets ? m.preset : 'regular']
  return {
    finish: pick('finish', m.finish, base.finish),
    curvature: pick('curvature', m.curvature, base.curvature),
    thickness: pick('thickness', m.thickness, base.thickness),
    frost: pick('frost', m.frost, base.frost),
    clarity: pick('clarity', m.clarity, base.clarity),
    dispersion: pick('dispersion', m.dispersion, base.dispersion),
  }
}

/** The optics of a material: the numbers WGlass renders. */
export function resolveGlassMaterial(input: GlassMaterialInput = 'regular'): ResolvedGlassMaterial {
  const spec = resolveGlassSpec(input)
  const k = THICKNESS[spec.thickness]
  const f = FINISH[spec.finish]
  const bend = spec.curvature === 'convex' ? k : spec.curvature === 'concave' ? -CONCAVE_REACH * k : 0
  const zoom = spec.curvature === 'convex' ? 1 + MAGNIFY * k : spec.curvature === 'concave' ? 1 - MINIFY * k : 1
  return {
    spec,
    optics: { bend, zoom, blur: FROST[spec.frost], saturate: f.saturate, rim: f.rim, sheen: f.sheen, grain: f.grain },
    dispersion: DISPERSION[spec.dispersion],
  }
}

/**
 * Optics lit up by touch (Apple: the glass flexes and energises with light under the finger):
 * `amount` 0 … 1 deepens the lensing and brightens the rim and the sheen.
 */
export function energizeGlassOptics(o: GlassOptics, amount = 1): GlassOptics {
  const a = clamp(amount, 0, 1)
  return {
    ...o,
    bend: o.bend * (1 + 0.15 * a),
    zoom: 1 + (o.zoom - 1) * (1 + 0.4 * a),
    rim: clamp(o.rim + 0.2 * a, 0, 1),
    sheen: clamp(o.sheen + 0.2 * a, 0, 1),
  }
}

/** `a` at t = 0 … `b` at t = 1. */
export function mixGlassOptics(a: GlassOptics, b: GlassOptics, t: number): GlassOptics {
  const m = (x: number, y: number) => x + (y - x) * t
  return { bend: m(a.bend, b.bend), zoom: m(a.zoom, b.zoom), blur: m(a.blur, b.blur), saturate: m(a.saturate, b.saturate), rim: m(a.rim, b.rim), sheen: m(a.sheen, b.sheen), grain: m(a.grain, b.grain) }
}

export function sameGlassOptics(a: GlassOptics, b: GlassOptics, eps = 1e-4): boolean {
  return (Object.keys(a) as (keyof GlassOptics)[]).every((key) => Math.abs(a[key] - b[key]) < eps)
}

export interface AnimateGlassOpticsOptions {
  /** ms (default 520). 0 jumps. */
  duration?: number
  easing?: (t: number) => number
  onUpdate: (o: GlassOptics) => void
  onDone?: () => void
}

/** M3's emphasized decelerate: the change lands quickly and settles softly. */
const SETTLE = cubicBezier(0.05, 0.7, 0.1, 1)

/** Animate optics from `from` to `to`, one value per frame. Returns a function that stops it. */
export function animateGlassOptics(from: GlassOptics, to: GlassOptics, { duration = 520, easing = SETTLE, onUpdate, onDone }: AnimateGlassOpticsOptions): () => void {
  const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 16) as unknown as number
  const caf = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : (id: number) => clearTimeout(id)
  if (duration <= 0 || sameGlassOptics(from, to)) {
    onUpdate(to)
    onDone?.()
    return () => {}
  }
  let start: number | null = null
  let id = 0
  let stopped = false
  const step = (now: number) => {
    if (stopped) return
    start ??= now
    const t = clamp((now - start) / duration, 0, 1)
    onUpdate(t >= 1 ? to : mixGlassOptics(from, to, easing(t)))
    if (t < 1) id = raf(step)
    else onDone?.()
  }
  id = raf(step)
  return () => {
    stopped = true
    caf(id)
  }
}

/**
 * The bend per axis of a saddle (anticlastic) glass: convex along `convex` (`x` across its width,
 * `y` across its height), concave along the other. The concave axis reaches out by `CONCAVE_REACH`,
 * as a concave material does, so it stays within the padding a material's layer already has. For
 * `MapOptions.axes` and `createLensMap`: a convex material then magnifies along one axis and
 * minifies along the other, its rim bending in at two ends and out at the other two. This is the
 * direct crossing the user approved for `saddle-inverse` (WGlass `saddleCorner: 'direct'`).
 */
export function saddleAxes(convex: 'x' | 'y'): readonly [number, number] {
  return convex === 'x' ? [SADDLE_CONVEX, -CONCAVE_REACH] : [-CONCAVE_REACH, SADDLE_CONVEX]
}

/**
 * The bend per axis of the user's `saddle` (WGlass `saddleCorner: 'outward'`): convex along both
 * axes — magnifying along the bar, and across it the rim samples inward so the bar's edge lines
 * *wrap outward* around the top, bottom and corners (iOS 26 Beta 5/6's bubble; see
 * `SADDLE_ACROSS`). Both gains are equal, so the bend is uniform 0.75 round the whole rim and the
 * corners need no zero crossing — the gradual transition the user asked for is the uniform blend.
 */
export function saddleAxesOutward(convex: 'x' | 'y'): readonly [number, number] {
  return convex === 'x' ? [SADDLE_CONVEX, SADDLE_ACROSS] : [SADDLE_ACROSS, SADDLE_CONVEX]
}

/**
 * The whole-surface lens map: R and G rise linearly across the glass (128 at its centre), so one
 * `feDisplacementMap` scale magnifies or minifies about the centre. Both axes share the longer
 * side's extent, so the zoom is uniform: with `scale = extent × (1 / zoom − 1)` a point p shows the
 * backdrop at c + (p − c) / zoom. `axes` (`[x, y]`, each within ±1) scales each ramp: a negative one
 * reverses that axis, so a saddle (`saddleAxes`) magnifies along one axis and minifies along the
 * other, there showing c + (p − c) × (1 + a × (1 / zoom − 1)).
 */
export function createLensMap({ width, height, axes }: { width: number; height: number; axes?: readonly [number, number] }): { data: Uint8ClampedArray; width: number; height: number; extent: number } {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const extent = Math.max(w, h)
  const [ax, ay] = axes ?? [1, 1]
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    const g = Math.round(128 + ((y + 0.5 - h / 2) / extent) * 255 * ay)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      data[i] = clamp(Math.round(128 + ((x + 0.5 - w / 2) / extent) * 255 * ax), 0, 255)
      data[i + 1] = clamp(g, 0, 255)
      data[i + 2] = 128
      data[i + 3] = 255
    }
  }
  return { data, width: w, height: h, extent }
}

/** The filter scale that zooms the lens map by `zoom` (1 = none). */
export function lensScale(extent: number, zoom: number): number {
  return extent * (1 / Math.max(0.5, zoom) - 1)
}

/** The layer's reach (px): the furthest a concave rim and a minifying lens sample past the glass,
 * plus the blur's 3 σ tail. The maps are built at the padded size and drawn at the filter region's
 * origin so every feImage covers the region — a Chromium quirk drops a multi-image chain's
 * displacement when its feImages do not (see `MapOptions.offset`). */
export function glassPad(width: number, height: number, bezel: number, blur: number): number {
  const band = Math.min(bezel, width / 2, height / 2)
  return Math.ceil(band * GLASS_MAX_OUTWARD + (Math.max(width, height) / 2) * (1 / GLASS_MIN_ZOOM - 1) + 3 * Math.max(0, blur)) + 1
}

/**
 * The per-axis contraction the lens map applies to the backdrop (`MapOptions.contract` in
 * `displacement.ts`): along each axis a point samples the backdrop at `c + (p − c) × f`, so the
 * composed rim pull (lens zoom, then bevel) may fall at most `f` px per px before it inverts and
 * mirrors the backdrop. The saddle's bevel maps take this so their convex side can be capped against
 * the fold; `zoom` is the material's.
 */
export function axesContract(axes: readonly [number, number], zoom: number): readonly [number, number] {
  const z = 1 / Math.max(0.5, zoom) - 1
  return [1 + axes[0] * z, 1 + axes[1] * z]
}

/**
 * A tileable grain for matte glass: fine white and dark specks on transparent, deterministic (the
 * same texture on every render and in tests). `size` px square.
 */
export function createGrainTexture(size = 96, seed = 7): Uint8ClampedArray {
  const n = Math.max(1, Math.round(size))
  const data = new Uint8ClampedArray(n * n * 4)
  let s = seed >>> 0 || 1
  const rand = () => {
    // xorshift32
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
  for (let i = 0; i < data.length; i += 4) {
    const v = rand()
    const light = v > 0.5
    const c = light ? 255 : 0
    data[i] = data[i + 1] = data[i + 2] = c
    // Light specks a little stronger than dark: etched glass scatters light, it does not darken.
    data[i + 3] = Math.round((light ? 0.16 : 0.1) * 255 * rand())
  }
  return data
}
