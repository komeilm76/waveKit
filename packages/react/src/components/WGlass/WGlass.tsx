/**
 * WGlass — a "Liquid Glass" surface with real refraction (a twin of the Vue WGlass; see its notes and
 * docs/Knowledge/liquid-glass.md §13).
 *
 * The rim is a convex bevel: each point of it shows what lies further *in*, the backdrop squeezed
 * into the edge and bent round the corners. `edge="bevel"` (default): the system's bevel, a band
 * `bezel` px wide (`auto`: 0.3 × the shorter side, at most 36 px) reaching `bend` × the band in at the
 * edge, on an inner layer (`.wk-glass__backdrop`, larger by the blur's reach) clipped back to the
 * shape by `.wk-glass__lens`, with the wash above it. `edge="magnify"`: the ray-traced profile
 * (`surface`, `thickness`, `minScale`) on the element itself (lifted drops, lenses, thumbs).
 *
 * The rim light (`.wk-glass__rim`, from `createRimLightMap`) is painted over the wash in every engine:
 * a fine line and a soft glow, brightest toward the key light at the upper left, echoed on the
 * opposite rim. Other engines get a frosted fallback (blur + saturation) under it.
 *
 * Materials (`material`, as in Vue; liquid-glass.md §14): named settings instead of numbers, a preset
 * or `{ preset?, finish, curvature, thickness, frost, clarity, dispersion }`. They drive the bevel's
 * signed strength, the whole-surface lens, the blur, the saturation, the rim light and the finish's
 * sheen and grain, and changes morph. `energized` lights the glass up under the pointer.
 */
import {
  animateGlassOptics,
  clampShapeRadius,
  radiusFromCorners,
  radiusKey,
  shapeMaskUrl,
  type ShapeRadius,
  bevelBand,
  createDispersionMaps,
  createDisplacementMap,
  createEdgeMask,
  createGrainTexture,
  createLensMap,
  createRimLightMap,
  energizeGlassOptics,
  axesContract,
  SADDLE_CORNER_OUTWARD,
  glassPad,
  lensScale,
  saddleAxes,
  saddleAxesOutward,
  refractionProfile,
  resolveGlassMaterial,
  sameGlassOptics,
  supportsSvgBackdropFilter,
  systemProfile,
  type GlassMaterialInput,
  type GlassOptics,
  type GlassSurface,
} from '@wavekit/core'
import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ElementType, type ReactNode, type HTMLAttributes } from 'react'
import { GlassSurface as GlassSurfaceProvider } from '../../hooks/useGlass.tsx'
import { useReducedMotion } from '../../hooks/useReducedMotion.ts'
import { cx } from '../../internal/cx.ts'
import { cachedMap } from './cache.ts'

export interface WGlassProps extends Omit<HTMLAttributes<HTMLElement>, 'as' | 'bend' | 'bezel' | 'blur' | 'energized' | 'material' | 'children' | 'className' | 'dispersion' | 'fallback' | 'feather' | 'minScale' | 'radius' | 'saddle' | 'refraction' | 'specular' | 'style' | 'surface' | 'thickness' | 'tint'> {
  as?: ElementType
  /** Corner radius in px (a large value for capsules), or `auto`: the element's own computed radius. */
  radius?: number | 'auto'
  /** Width of the curved bezel in px, or `auto` (bevel edge): three tenths of the shorter side, at most 36 px. */
  bezel?: number | 'auto'
  /** How far the rim reaches for what it shows (bevel edge), as a share of the bezel: 1 is the system's. */
  bend?: number
  /** Glass thickness in px (magnify edge: the strength of the ray-traced bend). */
  thickness?: number
  /** 0 … 1.5 multiplier on the physical refraction. */
  refraction?: number
  /** Backdrop blur in px, applied before refraction. */
  blur?: number
  /** Rim light strength 0 … 1 (0.6 and up lights the key corner fully). */
  specular?: number
  /** The bezel profile (kube.io's surface functions), on the element itself (`edge="magnify"`): `convex-circle` / `convex-squircle` bend inward (a dome). `concave` is the pure bowl — every rim sample pushes outward past the glass. `lip` is convex on the outside and concave in the middle (the switch's profile: edges refract, centre zooms out) — at knob proportions it folds, which is why controls compose it from a convex bevel + a minifying lens instead. */
  surface?: GlassSurface
  tint?: 'light' | 'dark' | 'none'
  /** Force the fallback (useful for comparisons). */
  fallback?: boolean
  /** The most the rim may squeeze the backdrop (local scale, 0 … 1): lower = a harder, more compressed edge. */
  minScale?: number
  /** Chromatic dispersion 0 … 1: red refracts more and blue less in the outer third of the bezel. */
  dispersion?: number
  /** A soft outline, in px (0 = the plain border-radius cut). The highlight then peaks just inside it. */
  feather?: number
  /** `bevel`: the system's convex bevel, squeezing the backdrop from further in into the rim (bars, buttons, cards, panels). `magnify`: the ray-traced profile on the element itself (lifted drops, lenses, thumbs). */
  edge?: 'bevel' | 'magnify'
  /** Named glass settings (a preset, or `{ preset?, finish, curvature, thickness, frost, clarity, dispersion }`); they replace `bend`, `blur`, `specular` and `dispersion`, and changes morph. */
  material?: GlassMaterialInput
  /** A saddle (anticlastic) glass: convex along this axis (`x` across its width, `y` across its height), concave along the other, so it magnifies one way and minifies the other. Materials only (their padded layer has the backdrop the concave axis reaches out for). */
  saddle?: 'x' | 'y'
  /** With `saddle`: the rim wraps outward — the bar's edge lines sweep around the top, bottom and corners (iOS 26 Beta 5/6's bubble; the user's spec). `'direct'` (default) crosses from the convex bend to the concave one through each corner (`saddle-inverse`). */
  saddleCorner?: 'direct' | 'outward'
  /** A bend at eight points round the rim, clockwise from the top `[T, TR, R, BR, B, BL, L, TL]`, each −1 … 1 (+ convex, − concave, 0 flat), interpolated smoothly between them (the glass lab's per-corner control). Replaces `saddle`/`saddleCorner`; materials only. */
  rimBends?: readonly number[]
  /** Overrides the material's zoom (the whole-surface lens): 0.85 minifies, 1.15 magnifies (the glass lab). Materials only. */
  zoom?: number
  /** Lit up by touch (pointer over or pressing): a deeper lens and brighter light. Materials only. */
  energized?: boolean
  className?: string
  style?: CSSProperties
  children?: ReactNode
}

/** A shape's corners scaled by `s` (a reduced-quality build draws the shape at a smaller canvas). */
function scaleShapeRadius(radius: ShapeRadius, s: number): ShapeRadius {
  if (typeof radius === 'number') return radius * s
  return radius.map((v) => v * s) as unknown as ShapeRadius
}

function toDataUrl(data: Uint8ClampedArray, w: number, h: number): string | null {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  // A CPU-backed canvas: a GPU one makes toDataURL wait for the compositor (hundreds of ms with glass on screen).
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const image = ctx.createImageData(w, h)
  image.data.set(data)
  ctx.putImageData(image, 0, 0)
  return canvas.toDataURL()
}

interface Maps {
  /** The plain map, or green's when dispersing. */
  displacement: string
  /** Red's and blue's maps (dispersion only). */
  r?: string
  b?: string
  scale: number
  /** The map was built at a reduced size for a resize stream: the feImage stretches it over the
   * region by this factor, and the consumed displacement scale multiplies by it (§32). */
  stretch: number
}

/* Dispersion: one displacement per channel, each kept to its own channel, then added back up. */
const CHANNELS = [
  { key: 'r', matrix: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0' },
  { key: 'g', matrix: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0' },
  { key: 'b', matrix: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0' },
] as const

/** Phrasing elements (e.g. a glass layer inside a `<button>`) cannot hold a `<div>`. */
const PHRASING = new Set(['span', 'a', 'button', 'label', 'em', 'strong', 'small', 'b', 'i', 'q', 'abbr', 'cite', 'code', 'mark', 's', 'u', 'sub', 'sup', 'time', 'output'])

/** An outline image as mask declarations, `size` px (or the whole box) at `at` px from the box's corner. */
function maskStyle(url: string, at: number, size?: { w: number; h: number }): CSSProperties {
  const position = `${at}px ${at}px`
  const extent = size ? `${size.w}px ${size.h}px` : '100% 100%'
  return {
    maskImage: `url(${url})`,
    WebkitMaskImage: `url(${url})`,
    maskPosition: position,
    WebkitMaskPosition: position,
    maskSize: extent,
    WebkitMaskSize: extent,
    maskRepeat: 'no-repeat',
    WebkitMaskRepeat: 'no-repeat',
  }
}

/**
 * The corner radius in px: the prop, or (`auto`) the element's computed corners. Physical corners,
 * which the browser has already resolved from logical ones for the writing direction. One number
 * when all four agree (the usual case: maps and their cache keys stay as they were).
 */
function radiusPx(radius: number | 'auto', node: HTMLElement | null, w: number, h: number): ShapeRadius {
  if (radius !== 'auto') return radius
  if (!node) return 0
  const cs = getComputedStyle(node)
  return radiusFromCorners([cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius], w, h)
}

export function WGlass({
  as: Tag = 'div',
  radius = 24,
  bezel = 18,
  bend = 1,
  thickness = 28,
  refraction = 1,
  blur = 2,
  specular = 0.5,
  surface = 'convex-squircle',
  tint = 'light',
  fallback = false,
  minScale = 0.25,
  dispersion = 0,
  feather = 0,
  edge = 'bevel',
  material,
  saddle,
  saddleCorner,
  rimBends,
  zoom,
  energized = false,
  className,
  style,
  children,
  ...rest
}: WGlassProps) {
  // A build counter: bumped whenever the maps change, so the filter's `url(#…)` changes with them —
  // a swapped feImage href alone does not re-render the backdrop (the compositor keeps the old one).
  const uid = useId()
  const [buildTick, setBuildTick] = useState(0)
  const filterId = `wk-glass-${uid}-${buildTick}`
  // True from the second build on: the first build has no composited backdrop to flush.
  const hasBuilt = useRef(false)
  // One frame of an invisible +0.001 on the filter scales after a rebuild: a swapped feImage href
  // alone does not re-raster the backdrop (the compositor keeps the old one) — a scale tick does,
  // as the material tween's per-frame scales already do.
  const [settle, setSettle] = useState(false)
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const el = useRef<HTMLElement | null>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [maps, setMaps] = useState<Maps | null>(null)
  /**
   * The previous build's map, kept briefly after every rebuild: the filter blends it (stretched onto
   * the current region) with the new one, weighted by the time since the swap, so a rebuild during a
   * resize *enters* at the state that was on screen and eases onto the new geometry — the rim follows
   * the box continuously instead of jumping at every throttle tick (discrete map swaps read as a
   * stutter over crisp backdrops, in light mode most of all). The fade is at most as long as the
   * rebuild interval, so overlapping fades cannot occur.
   */
  const [prevMap, setPrevMap] = useState<{ maps: Maps; w: number; h: number } | null>(null)
  const prevMapRef = useRef<{ maps: Maps; w: number; h: number } | null>(null)
  /** Bumped once per fade's end: a render is forced so the plain chain returns even when nothing
   * else re-renders (a prop-driven rebuild on a static glass would otherwise freeze mid-fade). */
  const [, setFadeTick] = useState(0)
  const fadeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  /** The canvas the maps were built for: the fade stretches the previous map onto the current region by it. */
  const builtDims = useRef({ w: 0, h: 0 })
  /** The swap clock (ms), shared by the map and rim fades. */
  const swappedAt = useRef(0)
  /** The fade's length (ms): the rebuild throttle's interval, so a fade is done at — or before — the next swap. */
  const FADE_MS = 50
  /**
   * Builds closer together than this are a resize stream (a width/height transition streaming
   * ResizeObserver events). Mid-stream, the box changes again before anyone can read a rim, so the
   * expensive maps drop to reduced quality — and a settle build restores the full ones (§32).
   */
  const STREAM_MS = 320
  /** Boxes larger than this are panels: mid-stream they keep the previous rim light and edge mask
   * (both stretch with the box: `background-size`/`mask-size` 100% 100%) and build their displacement
   * map at half size. Small controls (a lens, a knob) stay at full quality — their maps cost ~1 ms. */
  const STREAM_AREA = 20000
  /** The rebuild cadence mid-stream: one reduced build every ~90 ms keeps the main thread out of the
   * frames' way (measured: builds cost ≈ 20 ms on a 240 × 780 rail even reduced). */
  const STREAM_THROTTLE = 90
  /** How quiet the box must be (no ResizeObserver event) before the settle build restores full quality.
   * Longer than STREAM_MS: the settle build must not itself read as a stream. */
  const STREAM_SETTLE_MS = 400
  /** The previous rim-light map (a URL): faded out under the new one by the same clock. */
  const [prevRim, setPrevRim] = useState<string | null>(null)
  /** The rim light (white, alpha = light), painted over the wash in every engine. */
  const [rim, setRim] = useState<string | null>(null)
  /** The feathered outline (a mask image), independent of the refraction path. */
  const [mask, setMask] = useState<string | null>(null)
  /** The plain outline as a mask image for the oversized layer (a rounded overflow clip fails inside 3-D transforms). */
  const [shape, setShape] = useState<string | null>(null)
  const [supported, setSupported] = useState(false)
  const supportedRef = useRef(false)
  /** Mirrors of the map and rim states, readable inside the build callback without stale closures. */
  const mapsRef = useRef<Maps | null>(null)
  const rimRef = useRef<string | null>(null)
  const maskRef = useRef<string | null>(null)
  /** The build before this one (the stream's clock) and whether the last build ran reduced (§32). */
  const prevBuiltAt = useRef(-1e9)
  const builtReduced = useRef(false)
  const builtSizeRef = useRef({ w: 0, h: 0 })
  const streamTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  /* ---- Material: named settings resolved to optics, animated between changes. */
  const reduced = useReducedMotion()
  // Keyed by value: an inline object literal is a new object on every render.
  const materialKey = material === undefined ? '' : JSON.stringify(material)
  const resolved = useMemo(() => (material === undefined ? null : resolveGlassMaterial(material)), [materialKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const target = useMemo(() => (resolved ? (energized ? energizeGlassOptics(resolved.optics) : resolved.optics) : null), [resolved, energized])
  /** The optics on screen this frame (null: no material, the numeric props apply). */
  const [live, setLive] = useState<GlassOptics | null>(target)
  /** The largest blur of the running change: the layer's reach stays put while the blur animates. */
  const [padBlur, setPadBlur] = useState(target?.blur ?? 0)
  const tween = useRef<{ heading: GlassOptics | null; spec: string; stop: () => void; live: GlassOptics | null }>({ heading: target, spec: JSON.stringify(resolved?.spec), stop: () => {}, live: target })
  useEffect(() => {
    const t = tween.current
    if (!target) {
      t.stop()
      t.heading = null
      t.live = null
      setLive(null)
      return
    }
    if (t.heading && sameGlassOptics(t.heading, target)) return
    t.stop()
    t.heading = target
    const from = t.live ?? target
    const spec = JSON.stringify(resolved?.spec)
    // A new material morphs; touch alone answers faster.
    const duration = reduced || !t.live ? 0 : spec === t.spec ? 280 : 520
    t.spec = spec
    setPadBlur(Math.max(from.blur, target.blur))
    t.stop = animateGlassOptics(from, target, {
      duration,
      onUpdate: (o) => {
        t.live = o
        setLive(o)
      },
      onDone: () => setPadBlur(target.blur),
    })
  }, [target, resolved, reduced])
  useEffect(
    () => () => {
      tween.current.stop()
      if (fadeTimer.current) clearTimeout(fadeTimer.current)
    },
    [],
  )
  const blurNow = live?.blur ?? blur
  const rimNow = live ? live.rim : Math.min(1, Math.max(0, specular) * 1.6)
  const saturateNow = live ? Math.round(live.saturate * 1000) / 1000 : 1.6
  /** The whole-surface lens map (materials) and the matte grain tile. */
  const [lens, setLens] = useState<{ url: string; extent: number } | null>(null)
  const [grain, setGrain] = useState<string | null>(null)

  const useRefraction = supported && !fallback && maps !== null
  /** The bevel's refraction runs on an inner layer (the wash above it, the shadow outside it). */
  const layered = useRefraction && (resolved !== null || edge === 'bevel')
  /**
   * The layer's reach past the glass: the blur's (3 σ); the bevel samples inward, never outside the
   * glass — except with a material, whose concave rim and minifying lens reach out (any curvature,
   * so a morph never moves the layer).
   */
  const pad = !layered
    ? // The element path (a magnify bevel filtered on the element itself) samples inward only, but
      // its filter region must still reach past the box by the blur's 3 σ: the snapshot's own edge
      // is transparent black, and while a size transition outruns the maps' rebuild (a chip growing
      // its check mark, an expanding navigation rail) the blur mixes that edge into the rim — a
      // dark fringe. The padded region gives the blur real backdrop to read.
      supported && !fallback
      ? Math.ceil(3 * Math.max(0, blur)) + 1
      : 0
    : !resolved
      ? Math.ceil(3 * Math.max(0, blur)) + 1
      : glassPad(size.w, size.h, Math.min(bezel === 'auto' ? bevelBand(size.w, size.h) : bezel, size.w / 2, size.h / 2), padBlur)
  const matDispersion = resolved ? resolved.dispersion : null

  /** The corners the maps were last built for (`auto`), and a tick that rebuilds when they change. */
  const builtRadius = useRef('')
  const [cornerTick, setCornerTick] = useState(0)
  const sizeRef = useRef(size)
  sizeRef.current = size

  const build = useCallback(
    (w: number, h: number) => {
      const now = performance.now()
      const first = !hasBuilt.current
      // A size change on a panel is itself a stream's first tick: its full build costs ≈ 95 ms
      // (rim + mask + map + encodes on a 240 × 780 rail at 2×) right in the frame the size
      // changed, so panels build reduced until the box has gone quiet (the settle build restores).
      const sizeChanged = w !== builtSizeRef.current.w || h !== builtSizeRef.current.h
      const streaming = !first && (now - prevBuiltAt.current < STREAM_MS || (w * h > STREAM_AREA && sizeChanged))
      prevBuiltAt.current = now
      const big = w * h > STREAM_AREA
      // The maps' canvas is the padded glass: the shape keeps its geometry via the offset, the
      // margin is what the displaced sampling reads. The maps draw at the filter region's origin
      // so every feImage covers it (a Chromium quirk drops a multi-image chain's displacement
      // when its feImages do not — see MapOptions.offset).
      // Maps-independent (the render's `layered` reads `maps`): the same conditions as the build,
      // so the maps and the filter region agree whatever the render order. The element path pads
      // by the blur's reach alone (see `pad`): the region must not end at the box — its snapshot
      // edge is transparent black, and a resizing glass (chip, rail) shows it as a dark rim.
      const mapLayer = supportedRef.current && !fallback && (resolved !== null || edge === 'bevel')
      const padPx = !supportedRef.current || fallback ? 0 : !mapLayer ? Math.ceil(3 * Math.max(0, blur)) + 1 : !resolved ? Math.ceil(3 * Math.max(0, padBlur)) + 1 : glassPad(w, h, Math.min(bezel === 'auto' ? bevelBand(w, h) : bezel, w / 2, h / 2), padBlur)
      const mw = w + 2 * padPx
      const mh = h + 2 * padPx
      const mapOffset = [padPx, padPx] as const
      const r = clampShapeRadius(radiusPx(radius, el.current, w, h), w, h)
      builtRadius.current = radiusKey(r)
      // Mid-stream a panel keeps its existing mask: it stretches with the box and the feather's
      // softness scales with it (0.6 px → 1.5 px over a rail morph — imperceptible, unlike the
      // rim's glow), and the settle build restores the crisp feather.
      if (!(streaming && big && sizeChanged && maskRef.current)) {
        const m = feather > 0 && w >= 4 && h >= 4 ? cachedMap(`mask|${w}x${h}|${radiusKey(r)}|${feather}`, () => toDataUrl(createEdgeMask({ width: w, height: h, radius: r, feather }), Math.round(w), Math.round(h))) : null
        maskRef.current = m
        setMask(m)
      }
      // The shape's mask: a rounded rect, or a path when its corners differ (a split button's half).
      setShape(shapeMaskUrl(w, h, r))
      const b = Math.max(0, Math.min(bezel === 'auto' ? bevelBand(w, h) : bezel, w / 2, h / 2))
      // A feathered outline fades its outer ~1.5 feather px in: the light peaks there, not on the edge pixel.
      const hairlineAt = feather > 0 ? Math.max(1, feather * 2) : 0
      // The rim light at the screen's density (up to 2×): a 1× map smears the line on dense screens.
      // Mid-stream a panel builds its rim at 1× (≈ 14 ms instead of 72 on a 240 × 780 panel — the
      // expand morph starved at 2×): the geometry stays right with the box (a kept rim stretches
      // and its glow reads as a band that moves differently), and the settle build restores 2×.
      const res = Math.min(2, Math.max(1, Math.ceil(window.devicePixelRatio || 1)))
      const prevRimUrl = rimRef.current
      const rimKept = streaming && big && sizeChanged && !!prevRimUrl
      const rimRes = streaming && big ? 1 : res
      const nextRim = rimKept
        ? prevRimUrl
        : w >= 4 && h >= 4
          ? cachedMap(`rim|${w}x${h}|${radiusKey(r)}|${b}|${hairlineAt}|${rimRes}`, () => toDataUrl(createRimLightMap({ width: w, height: h, radius: r, bezel: b, hairlineAt, resolution: rimRes }), Math.round(w * rimRes), Math.round(h * rimRes)))
          : null
      rimRef.current = nextRim
      setRim(nextRim)
      if (nextRim && prevRimUrl && nextRim !== prevRimUrl) {
        setPrevRim(prevRimUrl)
        swappedAt.current = performance.now()
        if (fadeTimer.current) clearTimeout(fadeTimer.current)
        fadeTimer.current = setTimeout(() => setFadeTick((t) => t + 1), FADE_MS + 10)
      }
      if (!supportsSvgBackdropFilter() || fallback || w < 4 || h < 4) {
        mapsRef.current = null
        prevMapRef.current = null
        setPrevMap(null)
        return setMaps(null)
      }
      // A material's bend is the filter scale's sign and size (animated), so its map is the unit bevel.
      const mat = matDispersion !== null
      const bevel = mat || edge === 'bevel'
      const bnd = mat ? 1 : bend
      const disp = mat ? matDispersion : dispersion
      // A saddle bends each axis its own way (materials only: see `saddle`). The user's `saddle`
      // (`saddleCorner: 'outward'`) bends convex along BOTH axes, so the bar's edge lines wrap
      // outward around the top, bottom and corners; `saddle-inverse` ('direct', approved as-is)
      // crosses from its convex bend to its concave one through each corner.
      const sad = mat && saddle ? saddle : null
      const axes = sad ? (saddleCorner === 'outward' ? saddleAxesOutward(sad) : saddleAxes(sad)) : undefined
      // A saddle's convex rims compose the lens zoom with the bevel pull; pass the per-axis factors
      // so the painter caps the pull and the pair never folds (mirrored bands round the corners).
      // The lab's zoom override scales the lens about the same centre (the contract follows it).
      const z = resolved ? (zoom !== undefined ? Math.min(1.5, Math.max(0.5, zoom)) : resolved.optics.zoom) : 1
      const contract = axes && resolved ? axesContract(axes, z) : undefined
      // The lab's per-rim bends: eight points round the rim, replacing the axis blend (still fold-capped).
      const rim = resolved && rimBends && rimBends.length === 8 ? rimBends : undefined
      const rimContract = rim && resolved ? axesContract([1, 1] as const, z) : undefined
      // The corner easing (γ): leans the corners toward the across bend.
      const cornerOutward = axes && resolved && saddleCorner === 'outward' ? SADDLE_CORNER_OUTWARD : undefined
      setLens(
        mat
          ? cachedMap(`lens|${mw}x${mh}${sad ? `|saddle-${sad}` : ''}${rim ? '|rim' : ''}${zoom !== undefined ? `|z${z.toFixed(3)}` : ''}`, () => {
              const m = createLensMap({ width: mw, height: mh, axes: rim ? [1, 1] : axes })
              const url = toDataUrl(m.data, m.width, m.height)
              return url ? { url, extent: m.extent } : null
            })
          : null,
      )
      // Shared by every WGlass of the same geometry (identical buttons or fields build theirs once).
      /* Mid-stream a panel's displacement map is built at half size (¼ the pixels, ≈ 4 ms instead of
         ≈ 15 on a 240 × 780 rail): the feImage stretches it over the region (`preserveAspectRatio`,
         none) and the consumed scale compensates (Maps.stretch), so the refraction reads the same
         while the box keeps changing. The shape's geometry scales with the canvas. */
      const half = streaming && big
      const sc = half ? 0.5 : 1
      const mwd = Math.max(4, Math.round(mw * sc))
      const mhd = Math.max(4, Math.round(mh * sc))
      const hr = half ? scaleShapeRadius(r, sc) : r
      const hb = b * sc
      const ho = half ? ([Math.round(padPx * sc), Math.round(padPx * sc)] as const) : mapOffset
      const halfSig = half ? '|hs' : ''
      const rimSig = rim ? `|r${rim.map((v) => Math.round(v * 100)).join('.')}` : ''
      const key = bevel ? `maps|bevel|${mwd}x${mhd}|${radiusKey(hr)}|${hb}|${bnd}|${disp}${sad ? `|saddle-${sad}` : ''}${contract ? `|c${contract[0].toFixed(3)},${contract[1].toFixed(3)}` : ''}${cornerOutward ? `|out${cornerOutward}` : ''}${rimSig}${halfSig}` : `maps|magnify|${mwd}x${mhd}|${radiusKey(hr)}|${hb}|${thickness}|${surface}|${minScale}|${disp}${halfSig}`
      const built = cachedMap(key, (): Maps | null => {
        const profile = bevel ? systemProfile({ bezel: hb, bend: bnd }) : refractionProfile({ surface, bezel: hb, thickness, minScale })
        const opts = { width: mwd, height: mhd, radius: hr, bezel: hb, profile, offset: ho, axes: rim ? undefined : axes, contract: rim ? rimContract : contract, cornerOutward: rim ? undefined : cornerOutward, rimBends: rim } as const
        if (disp > 0) {
          const d = createDispersionMaps({ ...opts, amount: disp })
          const red = toDataUrl(d.r, d.width, d.height)
          const green = toDataUrl(d.g, d.width, d.height)
          const blue = toDataUrl(d.b, d.width, d.height)
          return red && green && blue ? { displacement: green, r: red, b: blue, scale: d.scale, stretch: 1 / sc } : null
        }
        const map = createDisplacementMap(opts)
        const displacement = toDataUrl(map.data, map.width, map.height)
        return displacement ? { displacement, scale: map.scale, stretch: 1 / sc } : null
      })
      setBuildTick((t) => t + 1)
      hasBuilt.current = true
      if (!first) {
        setSettle(true)
        if (settleTimer.current) clearTimeout(settleTimer.current)
        settleTimer.current = setTimeout(() => setSettle(false), 120)
      }
      const prev = mapsRef.current
      if (built && prev && built.displacement !== prev.displacement) {
        const next = { maps: prev, w: builtDims.current.w, h: builtDims.current.h }
        prevMapRef.current = next
        setPrevMap(next)
        swappedAt.current = performance.now()
        if (fadeTimer.current) clearTimeout(fadeTimer.current)
        fadeTimer.current = setTimeout(() => setFadeTick((t) => t + 1), FADE_MS + 10)
      } else if (!prev) {
        prevMapRef.current = null
        setPrevMap(null) // the first build: nothing to fade from
      }
      builtDims.current = { w: mwd, h: mhd }
      mapsRef.current = built
      setMaps(built)
      builtReduced.current = half || rimKept
      builtSizeRef.current = { w, h }
    },
    [radius, bezel, bend, thickness, surface, fallback, minScale, dispersion, feather, edge, saddle, saddleCorner, rimBends, zoom, matDispersion, resolved?.optics.zoom],
  )

  useEffect(() => {
    supportedRef.current = supportsSvgBackdropFilter()
    setSupported(supportedRef.current)
    setGrain(cachedMap('grain|96', () => toDataUrl(createGrainTexture(96), 96, 96)))
    const node = el.current
    if (!node) return
    // Layout size, not getBoundingClientRect(): glass often mounts mid-transform (a scaling popover).
    setSize({ w: node.offsetWidth, h: node.offsetHeight })
    if (typeof ResizeObserver === 'undefined') return // very old engines: keep the first-measured size
    let timer: ReturnType<typeof setTimeout> | undefined
    const ro = new ResizeObserver(([entry]) => {
      if (!entry) return
      const box = entry.borderBoxSize?.[0]
      const w = Math.round(box ? box.inlineSize : entry.contentRect.width)
      const h = Math.round(box ? box.blockSize : entry.contentRect.height)
      if (w === sizeRef.current.w && h === sizeRef.current.h) return
      // The settle build: once the box goes quiet after a reduced (mid-stream) build, restore
      // the full-quality maps — rim light, crisp mask and full-size displacement (§32).
      if (streamTimer.current) clearTimeout(streamTimer.current)
      streamTimer.current = setTimeout(() => {
        streamTimer.current = undefined
        if (builtReduced.current) rebuildRef.current?.()
      }, STREAM_SETTLE_MS)
      setSize({ w, h })
    })
    ro.observe(node)
    return () => {
      ro.disconnect()
      clearTimeout(timer)
      if (streamTimer.current) clearTimeout(streamTimer.current)
    }
  }, [])

  /*
   * `auto` radius: corners can change without a resize (a selected segment of a connected button
   * group morphs to round, a selected round toggle to square), which the size observer never sees.
   * Watch the glass and its host (a layer inherits the host's corners) for the attribute changes
   * that restyle them and for the end of a corner transition, and rebuild once the computed corners
   * differ from the ones the maps were built for. Its own style is not watched: this component writes
   * it (a material's tween does every frame).
   */
  useEffect(() => {
    const node = el.current
    if (radius !== 'auto' || !node || typeof MutationObserver === 'undefined') return
    const host = node.parentElement
    const check = () => {
      const { w, h } = sizeRef.current
      if (radiusKey(clampShapeRadius(radiusPx('auto', node, w, h), w, h)) !== builtRadius.current) setCornerTick((t) => t + 1)
    }
    const onEnd = (e: TransitionEvent) => {
      if (e.propertyName.endsWith('radius')) check()
    }
    const mo = new MutationObserver(check)
    mo.observe(node, { attributes: true, attributeFilter: ['class'] })
    if (host) mo.observe(host, { attributes: true, attributeFilter: ['class', 'style', 'data-pressed'] })
    node.addEventListener('transitionend', onEnd)
    host?.addEventListener('transitionend', onEnd)
    return () => {
      mo.disconnect()
      node.removeEventListener('transitionend', onEnd)
      host?.removeEventListener('transitionend', onEnd)
    }
  }, [radius])

  /*
   * Rebuild (throttled) when the size, the geometry props or (auto) the corners change. A pure
   * 60 ms debounce starves while a size transition streams resize events (every one resets it), so
   * the maps would stay stale for the whole animation: the rim would keep refracting by the old
   * geometry, and the mismatch between the displaced sampling and the grown box reads as a dark
   * crescent round the corners — the shadow that appears while a chip grows its check mark or a
   * navigation rail expands. The first change builds at once; later ones within the interval wait
   * for its end, and the last change settles. Maps are cached by size, so repeats cost nothing.
   */
  const builtAt = useRef(0)
  const rebuildTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  /** The RO effect (mounted once) reaches the latest rebuild through this mirror. */
  const rebuildRef = useRef<(() => void) | undefined>(undefined)
  const rebuild = useCallback(() => {
    if (rebuildTimer.current) {
      clearTimeout(rebuildTimer.current)
      rebuildTimer.current = undefined
    }
    // Mid-stream the cadence relaxes (STREAM_THROTTLE): the reduced build is cheap, but the throttle
    // tick's re-render, encode and canvas churn add up — the frames stay clear by building less.
    const throttle = builtReduced.current ? STREAM_THROTTLE : 50
    const since = performance.now() - builtAt.current
    if (since >= throttle) {
      builtAt.current = performance.now()
      build(sizeRef.current.w, sizeRef.current.h)
      return
    }
    rebuildTimer.current = setTimeout(() => {
      rebuildTimer.current = undefined
      builtAt.current = performance.now()
      build(sizeRef.current.w, sizeRef.current.h)
    }, throttle - since)
  }, [build])
  useEffect(() => {
    rebuildRef.current = rebuild
    rebuild()
    return () => {
      if (rebuildTimer.current) clearTimeout(rebuildTimer.current)
    }
  }, [size.w, size.h, rebuild, cornerTick])

  const at = pad
  // The fade's progress (0 = the previous map, 1 = the new one): time since the swap, re-read per
  // render — a resize streams renders, so the fade tracks the animation; frozen past its end.
  const fadeT = prevMap && maps ? Math.min(1, Math.max(0, (performance.now() - swappedAt.current) / FADE_MS)) : 1
  /** The previous map's feImage placement: stretched onto the current region, so the blend mixes two
   * maps that both describe the current box, the old geometry easing onto the new one. */
  const fadeImage = prevMap && maps && fadeT < 1 ? { url: prevMap.maps.displacement, x: layered ? undefined : -at, y: layered ? undefined : -at, w: size.w + 2 * at, h: size.h + 2 * at } : null
  /** The bevel's filter scale this frame: a material's signed bend (convex in, concave out). */
  const bevelScale = maps ? maps.scale * maps.stretch * (live ? live.bend : 1) * refraction + (settle ? 0.001 : 0) : 0
  // The lab's zoom override, as a ratio on the material's own zoom (the lens map stays the unit ramp).
  const zoomRatio = resolved && zoom !== undefined ? Math.min(1.5, Math.max(0.5, zoom)) / resolved.optics.zoom : 1
  const outline = mask ?? shape

  return (
    <Tag
      {...rest}
      ref={el}
      className={cx('wk-glass', `wk-glass--${tint}`, { 'wk-glass--refraction': useRefraction, 'wk-glass--layered': layered, 'wk-glass--lit': rim !== null }, resolved && ['wk-glass--material', `wk-glass--finish-${resolved.spec.finish}`, `wk-glass--curve-${resolved.spec.curvature}`, `wk-glass--depth-${resolved.spec.thickness}`, `wk-glass--clarity-${resolved.spec.clarity}`], className)}
      style={
        {
          '--wk-glass-radius': radius === 'auto' ? undefined : `${radius}px`,
          '--wk-glass-blur': `${blurNow}px`,
          '--wk-glass-specular': String(live ? live.rim * 0.6 : specular),
          // Layered, the element itself must not filter: it would be the inner layer's backdrop root.
          backdropFilter: layered ? 'none' : useRefraction ? `url(#${filterId})` : undefined,
          ...(mask && !layered ? maskStyle(mask, 0) : {}),
          ...style,
        } as CSSProperties
      }
    >
      {layered && (
        <span className="wk-glass__lens" aria-hidden="true">
          <span className="wk-glass__backdrop" data-pad={pad} style={{ '--_reach': `${pad}px`, backdropFilter: `url(#${filterId})`, ...(outline ? maskStyle(outline, pad, size) : {}) } as CSSProperties} />
        </span>
      )}
      {useRefraction && maps && (
        <svg className="wk-glass__defs" aria-hidden="true" focusable="false" colorInterpolationFilters="sRGB">
          {/* Layered, the region starts at the (already padded) backdrop layer's origin; the element
              path pads here: it must include the reach past the box (see `pad`). */}
          <filter id={filterId} x={layered ? 0 : -pad} y={layered ? 0 : -pad} width={size.w + 2 * at} height={size.h + 2 * at} filterUnits="userSpaceOnUse">
            <feGaussianBlur in="SourceGraphic" stdDeviation={blurNow} result="blurred" />
            {/* The whole-surface lens (materials): zooms the frosted backdrop about the centre. */}
            {lens && (
              <>
                <feImage href={lens.url} x={layered ? undefined : -at} y={layered ? undefined : -at} width={size.w + 2 * at} height={size.h + 2 * at} result="lens" preserveAspectRatio="none" />
                <feDisplacementMap in="blurred" in2="lens" scale={live ? lensScale(lens.extent, live.zoom * zoomRatio) * refraction + (settle ? 0.001 : 0) : 0} xChannelSelector="R" yChannelSelector="G" result="zoomed" />
              </>
            )}
            {maps.r && maps.b ? (
              <>
                {CHANNELS.map((c) => (
                  <Fragment key={c.key}>
                    <feImage href={c.key === 'r' ? maps.r : c.key === 'b' ? maps.b : maps.displacement} x={layered ? undefined : -at} y={layered ? undefined : -at} width={size.w + 2 * at} height={size.h + 2 * at} result={`map-${c.key}`} preserveAspectRatio="none" />
                    <feDisplacementMap in={lens ? 'zoomed' : 'blurred'} in2={`map-${c.key}`} scale={bevelScale} xChannelSelector="R" yChannelSelector="G" result={`shift-${c.key}`} />
                    <feColorMatrix in={`shift-${c.key}`} type="matrix" values={c.matrix} result={`only-${c.key}`} />
                  </Fragment>
                ))}
                <feComposite in="only-r" in2="only-g" operator="arithmetic" k2="1" k3="1" result="rg" />
                <feComposite in="rg" in2="only-b" operator="arithmetic" k2="1" k3="1" result="refracted" />
              </>
            ) : (
              <>
                <feImage href={maps.displacement} x={layered ? undefined : -at} y={layered ? undefined : -at} width={size.w + 2 * at} height={size.h + 2 * at} result="map" preserveAspectRatio="none" />
                {/* The fade: the previous map (stretched onto this region) rules at the swap and
                    yields to the new one over FADE_MS, so a rebuild during a resize enters where the
                    old one was — the rim eases onto the new geometry instead of jumping. */}
                {fadeImage && <feImage href={fadeImage.url} x={fadeImage.x} y={fadeImage.y} width={fadeImage.w} height={fadeImage.h} result="map-prev" preserveAspectRatio="none" />}
                {fadeImage && <feComposite in="map" in2="map-prev" operator="arithmetic" k2={String(fadeT)} k3={String(1 - fadeT)} result="map-blended" />}
                <feDisplacementMap in={lens ? 'zoomed' : 'blurred'} in2={fadeImage ? 'map-blended' : 'map'} scale={bevelScale} xChannelSelector="R" yChannelSelector="G" result="refracted" />
              </>
            )}
            <feColorMatrix in="refracted" type="saturate" values={String(saturateNow)} />
          </filter>
        </svg>
      )}
      {resolved && (
        <>
          <span className="wk-glass__sheen" aria-hidden="true" style={{ opacity: String(Math.round((live?.sheen ?? 0) * 1000) / 1000) }} />
          <span className="wk-glass__grain" aria-hidden="true" style={{ opacity: String(Math.round((live?.grain ?? 0) * 1000) / 1000), backgroundImage: grain ? `url(${grain})` : undefined }} />
        </>
      )}
      {prevRim && rim && fadeT < 1 && <span className="wk-glass__rim" aria-hidden="true" style={{ backgroundImage: `url(${prevRim})`, opacity: String(Math.round(rimNow * 1000) / 1000 * (1 - fadeT)) }} />}
      {rim && <span className="wk-glass__rim" aria-hidden="true" style={{ backgroundImage: `url(${rim})`, opacity: String(Math.round(rimNow * 1000) / 1000) }} />}
      {/* Content on glass does not follow the site-wide glass switch (see GlassSurfaceContext). */}
      <GlassSurfaceProvider on>
        {typeof Tag === 'string' && PHRASING.has(Tag) ? <span className="wk-glass__content">{children}</span> : <div className="wk-glass__content">{children}</div>}
      </GlassSurfaceProvider>
    </Tag>
  )
}
