<script setup lang="ts">
/**
 * WGlass — a "Liquid Glass" surface with real refraction.
 *
 * The rim is a convex bevel (docs/Knowledge/liquid-glass.md §13): convex glass keeps its rays inside,
 * so each point of the rim shows what lies further *in* — the backdrop squeezed into the edge and
 * bent round the corners, which is what makes the glass read as a thick lens, not a flat pane.
 *
 * - `edge="bevel"` (default; iOS 26 bars, buttons, cards and panels): the system's bevel. A band
 *   `bezel` px wide (`auto`: three tenths of the shorter side, at most 36 px — larger glass is
 *   thicker) whose outermost pixel shows what lies `bend` × the band further in, falling as
 *   1 − √((2 − x)·x) across it. Chromium renders it into an SVG filter on an inner layer
 *   (`.wk-glass__backdrop`, larger than the glass by the blur's reach so the blur reads the real
 *   backdrop at the edge), clipped back to the shape by `.wk-glass__lens`; the wash is that layer's
 *   background, above the refracted backdrop.
 * - `edge="magnify"` (lifted drops, lenses, thumbs): the ray-traced profile (Snell's law through
 *   `surface` of `thickness`, `minScale` against fold-over), filtered on the element itself.
 *
 * The rim light is painted *over* the wash, as the system paints it, by `.wk-glass__rim` (a map from
 * `createRimLightMap`): a fine line on the edge and a soft glow inside it, brightest where the rim
 * faces the key light at the upper left, less on the opposite rim, dim between. It is the same in
 * every engine: Safari and Firefox get it over a frosted fallback (blur + saturation).
 *
 * Edge controls: `dispersion` (red/blue split in the outer band of the rim) and `feather` (a soft
 * outline instead of a one-pixel cut, with the light peaking just inside it).
 *
 * **Materials** (`material`, liquid-glass.md §14): named settings instead of numbers — a preset
 * (`regular`, `clear`, `frosted`, `satin`, `crystal`) or `{ preset?, finish, curvature, thickness,
 * frost, clarity, dispersion }`. A material takes over the bevel's strength, the blur, the
 * saturation and the rim light, adds the whole-surface lens (convex magnifies, concave minifies, a
 * second displacement pass) and the finish's layers (`.wk-glass__sheen`, `.wk-glass__grain`), and sets
 * the wash and the shadow by class. Changing it morphs: every value animates (curvature is a signed
 * scale on one map, so convex → flat → concave builds nothing new); only a new dispersion rebuilds
 * the maps. `energized` (pointer over or pressing) deepens the lens and brightens the light, as
 * Apple's glass energises under the finger. Reduced motion: changes apply at once.
 *
 * `radius="auto"` reads the element's own computed corner radii when the maps are built, so glass
 * used as a component's background layer (`.wk-glass-layer`, `border-radius: inherit`) follows the
 * theme's roundness, corner by corner: a split button's half (a round end and a tight end) gets its
 * shape, rim light and bend along its real outline. Maps are shared between surfaces of the same geometry (a cache of data URLs),
 * so a row of identical glass buttons builds them once. Content on this glass does not follow the
 * site-wide glass switch (glass inside glass refracts only the panel).
 */
import {
  clampShapeRadius,
  radiusFromCorners,
  radiusKey,
  shapeMaskUrl,
  type ShapeRadius,
  createDispersionMaps,
  createDisplacementMap,
  createEdgeMask,
  bevelBand,
  createRimLightMap,
  createGrainTexture,
  createLensMap,
  animateGlassOptics,
  energizeGlassOptics,
  axesContract,
  lensScale,
  saddleAxes,
  saddleAxesOutward,
  SADDLE_CORNER_OUTWARD,
  resolveGlassMaterial,
  sameGlassOptics,
  glassPad,
  refractionProfile,
  systemProfile,
  supportsSvgBackdropFilter,
  type GlassMaterialInput,
  type GlassOptics,
  type GlassSurface,
} from '@wavekit/core'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'
import { provideGlassSurface } from '../../composables/useGlass.ts'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'
import { cachedMap } from './cache.ts'

defineOptions({ name: 'WGlass' })

const props = withDefaults(
  defineProps<{
    as?: string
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
  }>(),
  {
    as: 'div',
    radius: 24,
    bezel: 18,
    bend: 1,
    thickness: 28,
    refraction: 1,
    blur: 2,
    specular: 0.5,
    surface: 'convex-squircle',
    tint: 'light',
    minScale: 0.25,
    dispersion: 0,
    feather: 0,
    edge: 'bevel',
    material: undefined,
    energized: false,
  },
)
defineSlots<{ default?: () => unknown }>()
provideGlassSurface(() => true)

/** Phrasing elements (e.g. a glass layer inside a `<button>`) cannot hold a `<div>`. */
const PHRASING = new Set(['span', 'a', 'button', 'label', 'em', 'strong', 'small', 'b', 'i', 'q', 'abbr', 'cite', 'code', 'mark', 's', 'u', 'sub', 'sup', 'time', 'output'])
const contentTag = computed(() => (PHRASING.has(props.as) ? 'span' : 'div'))

/** A build counter: bumped whenever the maps change, so the filter's `url(#…)` changes with them —
 * a swapped feImage href alone does not re-render the backdrop (the compositor keeps the old one). */
const uid = useId()
const buildTick = ref(0)
const filterId = computed(() => `wk-glass-${uid}-${buildTick.value}`)
const el = ref<HTMLElement | null>(null)
const size = ref({ w: 0, h: 0 })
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
const maps = ref<Maps | null>(null)
/** The canvas the maps were built for (`mapDims` at build time): the fade stretches the previous
 * map onto the current region by it. */
const builtDims = ref({ w: 0, h: 0 })
/**
 * The previous build's map, kept briefly after every rebuild: the filter blends it (stretched onto
 * the current region) with the new one, weighted by the time since the swap, so a rebuild during a
 * resize *enters* at the state that was on screen and eases onto the new geometry — the rim follows
 * the box continuously instead of jumping at every throttle tick (the transition shadow's residue:
 * discrete map swaps read as a stutter over crisp backdrops, in light mode most of all). The fade
 * is at most as long as the rebuild interval, so overlapping fades cannot occur.
 */
const prevMap = ref<{ maps: Maps; w: number; h: number } | null>(null)
/** Bumped once per fade's end: a render is forced so the plain chain returns even when nothing else
 * re-renders (a prop-driven rebuild on a static glass would otherwise freeze mid-fade). */
const fadeTick = ref(0)
let fadeTimer: ReturnType<typeof setTimeout> | null = null
/** The previous rim-light map (a URL): faded out under the new one by the same clock, so the glow
 * eases onto the new geometry with the refraction (its band stretches with the box meanwhile). */
const prevRim = ref<string | null>(null)
const swappedAt = ref(0)
/** The fade's length (ms): the rebuild throttle's interval, so a fade is always done before — or at —
 * the next swap. */
const FADE_MS = 50
/** The rim light (white, alpha = light; see createRimLightMap), painted over the wash in every engine. */
const rim = ref<string | null>(null)
/** The feathered outline (a mask image), independent of the refraction path. */
const mask = ref<string | null>(null)
/**
 * The plain outline as a mask image, for the oversized refraction layer. The lens's rounded overflow
 * clip is not enough on its own: inside a 3-D transformed ancestor (a tilting card's media) Chromium
 * clips a backdrop-filtered layer to the rectangle only, which shows square corners on a capsule.
 */
const shape = ref<string | null>(null)
const supported = ref(false)
const useRefraction = computed(() => supported.value && !props.fallback && maps.value !== null)
/* ---- Material: named settings resolved to optics, animated between changes. */
const reduced = useReducedMotion()
const resolved = computed(() => (props.material !== undefined ? resolveGlassMaterial(props.material) : null))
/** The optics the surface heads for (null: no material, the numeric props apply). */
const target = computed<GlassOptics | null>(() => {
  const r = resolved.value
  return r ? (props.energized ? energizeGlassOptics(r.optics) : r.optics) : null
})
/** The optics on screen this frame. */
const live = shallowRef<GlassOptics | null>(null)
/** The largest blur of the running change: the layer's reach stays put while the blur animates. */
const padBlur = ref(0)
let heading: GlassOptics | null = null
let lastSpec = ''
let stopTween = () => {}
watch(
  target,
  (to) => {
    if (!to) {
      stopTween()
      heading = null
      live.value = null
      return
    }
    if (heading && sameGlassOptics(heading, to)) return // a re-render with the same material
    stopTween()
    heading = to
    const from = live.value ?? to
    const spec = JSON.stringify(resolved.value?.spec)
    // A new material morphs; touch alone answers faster.
    const duration = reduced.value || !live.value ? 0 : spec === lastSpec ? 280 : 520
    lastSpec = spec
    padBlur.value = Math.max(from.blur, to.blur)
    stopTween = animateGlassOptics(from, to, {
      duration,
      onUpdate: (o) => (live.value = o),
      onDone: () => (padBlur.value = to.blur),
    })
  },
  { immediate: true },
)
/** This frame's blur, rim strength and saturation (the material's, or the props'). */
const blurNow = computed(() => live.value?.blur ?? props.blur)
const rimNow = computed(() => (live.value ? live.value.rim : Math.min(1, Math.max(0, props.specular) * 1.6)))
const saturateNow = computed(() => (live.value ? Math.round(live.value.saturate * 1000) / 1000 : 1.6))
/** The whole-surface lens map (materials): a linear ramp, zoomed by the filter scale. */
const lens = ref<{ url: string; extent: number } | null>(null)
/** The matte grain tile (materials). */
const grain = ref<string | null>(null)

/** The bevel's refraction runs on an inner layer (the wash above it, the shadow outside it). */
const layered = computed(() => useRefraction.value && (resolved.value !== null || props.edge === 'bevel'))
/**
 * How far the inner layer reaches past the glass (px): the blur's reach (3 σ), so the blur near the
 * edge reads the real backdrop instead of transparent pixels (a dark, washed-out fringe). The bevel
 * samples inward, so the refraction itself never reads outside the glass — except with a material,
 * whose concave rim and minifying lens reach outside it: then their furthest reach is added (for
 * any curvature, so a morph never moves the layer).
 */
const pad = computed(() => {
  if (!layered.value) {
    // The element path (a magnify bevel filtered on the element itself) samples inward only, but its
    // filter region must still reach past the box by the blur's 3 σ: the snapshot's own edge is
    // transparent black, and while a size transition outruns the maps' rebuild (a chip growing its
    // check mark, an expanding navigation rail) the blur mixes that edge into the rim — a dark
    // fringe the rim light cannot cover. The padded region gives the blur real backdrop to read.
    return supported.value && !props.fallback ? Math.ceil(3 * Math.max(0, props.blur)) + 1 : 0
  }
  if (!resolved.value) return Math.ceil(3 * Math.max(0, props.blur)) + 1
  const { w, h } = size.value
  const band = Math.min(props.bezel === 'auto' ? bevelBand(w, h) : props.bezel, w / 2, h / 2)
  return glassPad(w, h, band, padBlur.value)
})

/** The maps' canvas: the glass grown by the layer's reach; the maps draw at the filter region's
 * origin so every feImage covers it (a Chromium quirk drops a multi-image chain's displacement
 * when its feImages do not — see MapOptions.offset). */
const mapDims = computed(() => ({ w: size.value.w + 2 * pad.value, h: size.value.h + 2 * pad.value }))
/** The region the maps were BUILT for. The filter region binds to this, not to the live size: a
 * resizing glass streams an RO event per frame, and a region that tracks the box re-rasterizes the
 * whole filtered backdrop on every frame (the rail morph stuttered on exactly that). Bound to the
 * build instead, the region moves at the builds' throttled cadence — the same lag the maps already
 * have — and the SVG subtree stays untouched between builds. */
const builtRegion = ref({ ...mapDims.value })
/** Where every feImage starts: the filter region's origin. Layered, the region already starts at
 * the padded backdrop layer's origin (0); the element path's region starts at −pad (see `pad`), so
 * the maps — drawn with the pad as their offset — must be placed there to keep covering it. */
const feImageAt = computed(() => (layered.value ? undefined : -pad.value))

let ro: ResizeObserver | null = null
let timer: ReturnType<typeof setTimeout> | null = null
/** When the maps were last built (the throttle's clock, ms). */
let builtAt = 0
/** The build before this one (the stream's clock): builds within STREAM_MS are a stream. */
let prevBuiltAt = -1e9
/** The size the maps were last built for: a size change on a panel starts a reduced build even
 * before the stream proves itself (its first tick otherwise costs a full build mid-frame). */
let builtSize = { w: 0, h: 0 }
/** The last build ran at reduced quality (mid-stream): a quiet box rebuilds at full quality. */
let builtReduced = false
let streamTimer: ReturnType<typeof setTimeout> | null = null
/**
 * The rebuild cadence while changes stream in. A pure 60 ms debounce starves while a size
 * transition streams resize events (every one resets it), so the maps would stay stale for the
 * whole animation: the rim would keep refracting by the old geometry, and the mismatch between the
 * displaced sampling and the grown box reads as a dark crescent round the corners — the shadow that
 * appears while a chip grows its check mark or a navigation rail expands. The first change builds
 * at once; later ones within the interval wait for its end, and the last change settles. Maps are
 * cached by size, so repeated sizes cost nothing.
 */
const REBUILD_THROTTLE = 50

/**
 * Builds closer together than this are a resize stream (a width/height transition streaming
 * ResizeObserver events). Mid-stream, the box changes again before anyone can read a rim, so the
 * expensive maps drop to reduced quality — and a settle build restores the full ones (§32).
 */
const STREAM_MS = 320
/** Boxes larger than this are panels: mid-stream they keep the previous rim light and edge mask
 * (both stretch with the box: `background-size`/`mask-size` 100% 100%) and build their displacement
 * map at half size. Small controls (a lens, a knob) stay at full quality — their maps cost ~1 ms,
 * and a prop change (a feather, a corner) at an unchanged size must always rebuild. */
const STREAM_AREA = 20000
/** The rebuild cadence mid-stream: one reduced build every ~90 ms keeps the main thread out of the
 * frames' way (measured: builds cost ≈ 20 ms on a 240 × 780 rail even reduced). */
const STREAM_THROTTLE = 90
/** How quiet the box must be (no ResizeObserver event) before the settle build restores full quality.
 * Longer than STREAM_MS: the settle build must not itself read as a stream. */
const STREAM_SETTLE_MS = 400

/** A shape's corners scaled by `s` (a reduced-quality build draws the shape at a smaller canvas). */
function scaleShapeRadius(radius: ShapeRadius, s: number): ShapeRadius {
  if (typeof radius === 'number') return radius * s
  return radius.map((v) => v * s) as unknown as ShapeRadius
}

function toDataUrl(data: Uint8ClampedArray, w: number, h: number): string | null {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  // A CPU-backed canvas: it is only filled and encoded. A GPU canvas makes toDataURL wait for the GPU
  // to finish its queued work — with glass on screen that is hundreds of ms (measured: 555–1050 ms vs
  // 1 ms in Chrome), which delayed every glass menu's first frame and stalled its morph.
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const image = ctx.createImageData(w, h)
  image.data.set(data)
  ctx.putImageData(image, 0, 0)
  return canvas.toDataURL()
}

/**
 * The corner radius in px: the prop, or (`auto`) the element's computed corners. Physical corners,
 * which the browser has already resolved from logical ones for the writing direction. One number
 * when all four agree (the usual case: maps and their cache keys stay as they were).
 */
function radiusPx(w: number, h: number): ShapeRadius {
  if (props.radius !== 'auto') return props.radius
  if (!el.value) return 0
  const cs = getComputedStyle(el.value)
  return radiusFromCorners([cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius], w, h)
}

function buildMask(w: number, h: number, r: ShapeRadius) {
  if (props.feather <= 0 || w < 4 || h < 4) {
    mask.value = null
    return
  }
  const radius = clampShapeRadius(r, w, h)
  mask.value = cachedMap(`mask|${w}x${h}|${radiusKey(radius)}|${props.feather}`, () => toDataUrl(createEdgeMask({ width: w, height: h, radius, feather: props.feather }), Math.round(w), Math.round(h)))
}

/** The corners the maps were last built for (`auto`): see `watchCorners`. */
let builtRadius = ''

/** True from the second build on: the first build has no composited backdrop to flush. */
const hasBuilt = ref(false)
const settle = ref(false)
let settleTimer: ReturnType<typeof setTimeout> | null = null
/** One frame of an invisible +0.001 on the filter scales after a rebuild: a swapped feImage href
 * alone does not re-raster the backdrop (the compositor keeps the old one) — a scale tick does, as
 * the material tween's per-frame scales already do. */
function settleSoon() {
  settle.value = true
  if (settleTimer) clearTimeout(settleTimer)
  const clear = () => {
    settle.value = false
    settleTimer = null
  }
  settleTimer = setTimeout(clear, 120)
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(clear))
}

function build() {
  builtAt = performance.now()
  const first = !hasBuilt.value
  hasBuilt.value = true
  const { w, h } = size.value
  // A size change on a panel is itself a stream's first tick: its full build costs ≈ 95 ms
  // (rim + mask + map + encodes on a 240 × 780 rail at 2×) right in the frame the size changed,
  // so panels build reduced until the box has gone quiet (the settle build restores quality).
  const sizeChanged = w !== builtSize.w || h !== builtSize.h
  const streaming = !first && (builtAt - prevBuiltAt < STREAM_MS || (w * h > STREAM_AREA && sizeChanged))
  prevBuiltAt = builtAt
  // The maps' canvas is the padded glass (see mapDims): the shape keeps its geometry via the
  // offset, the margin is what the displaced sampling reads.
  // The maps' pad, independent of `layered` (which reads `maps`): the same conditions as the map
  // build itself, so the maps and the filter region agree whatever the render order. The layered
  // paths reach outward (a material's concave rim, its minifying lens) plus the blur; the element
  // path pads by the blur's reach alone, so its filter region never ends at the box — the
  // snapshot's edge is transparent black, and a resizing glass (chip, rail) would show it as a dark
  // rim while the maps lag the transition.
  const mapLayer = supported.value && !props.fallback && (resolved.value !== null || props.edge === 'bevel')
  const mapPad = !mapLayer
    ? supported.value && !props.fallback
      ? Math.ceil(3 * Math.max(0, props.blur)) + 1
      : 0
    : resolved.value
      ? glassPad(w, h, Math.min(props.bezel === 'auto' ? bevelBand(w, h) : props.bezel, w / 2, h / 2), padBlur.value)
      : Math.ceil(3 * Math.max(0, props.blur)) + 1
  const mw = w + 2 * mapPad
  const mh = h + 2 * mapPad
  const mapOffset = [mapPad, mapPad] as const
  const big = w * h > STREAM_AREA
  const r = radiusPx(w, h)
  // Mid-stream a panel keeps its existing mask: it stretches with the box and the feather's
  // softness scales with it (0.6 px → 1.5 px over a rail morph — imperceptible, unlike the rim's
  // glow), and the settle build restores the crisp feather. Rebuilding it every tick (16 ms) on
  // top of the rim doubled the build cost and starved the frames again.
  if (!(streaming && big && sizeChanged && mask.value)) buildMask(w, h, r)
  const radius = clampShapeRadius(r, w, h)
  builtRadius = radiusKey(radius)
  // The shape's mask: a rounded rect, or a path when its corners differ (a split button's half).
  shape.value = shapeMaskUrl(w, h, radius)
  const bezel = Math.max(0, Math.min(props.bezel === 'auto' ? bevelBand(w, h) : props.bezel, w / 2, h / 2))
  // A feathered outline fades its outer ~1.5 feather px in: the light peaks there, not on the edge pixel.
  const hairlineAt = props.feather > 0 ? Math.max(1, props.feather * 2) : 0
  // The rim light at the screen's density (up to 2×): a 1× map smears the line on dense screens.
  // Mid-stream a panel builds its rim at 1× (≈ 14 ms instead of 72 on a 240 × 780 panel — the
  // expand morph starved at 2×): the geometry stays right with the box (a kept rim stretches and
  // its glow reads as a band that moves differently), and the settle build restores the 2× line.
  const res = Math.min(2, Math.max(1, Math.ceil(window.devicePixelRatio || 1)))
  const prevRimUrl = rim.value
  const rimKept = streaming && big && sizeChanged && !!prevRimUrl
  // Small glasses rebuild their rim mid-stream too (it is ~1 ms at their size), but at 1×: a 2×
  // rim on every streamed tick is wasted work the frame never gets back before the settle build.
  const rimRes = streaming && !rimKept ? 1 : res
  const nextRim = rimKept
      ? prevRimUrl
      : w >= 4 && h >= 4
        ? cachedMap(`rim|${w}x${h}|${radiusKey(radius)}|${bezel}|${hairlineAt}|${rimRes}`, () =>
            toDataUrl(createRimLightMap({ width: w, height: h, radius, bezel, hairlineAt, resolution: rimRes }), Math.round(w * rimRes), Math.round(h * rimRes)),
          )
        : null
  rim.value = nextRim
  if (nextRim && prevRimUrl && nextRim !== prevRimUrl) {
    prevRim.value = prevRimUrl
    swappedAt.value = performance.now()
    if (fadeTimer) clearTimeout(fadeTimer)
    fadeTimer = setTimeout(() => {
      fadeTimer = null
      fadeTick.value++
    }, FADE_MS + 10)
  }
  if (!supported.value || props.fallback || w < 4 || h < 4) {
    maps.value = null // drop stale (large) data-URL maps — they no longer match the surface
    prevMap.value = null
    return
  }
  const mat = resolved.value
  // A material's bend is the filter scale's sign and size (animated), so its map is the unit bevel.
  const bevel = mat !== null || props.edge === 'bevel'
  const bend = mat ? 1 : props.bend
  const dispersion = mat ? mat.dispersion : props.dispersion
  // A saddle bends each axis its own way (materials only: see `saddle`). The user's `saddle`
  // (`saddleCorner: 'outward'`) bends convex along BOTH axes, so the bar's edge lines wrap outward
  // around the top, bottom and corners; `saddle-inverse` ('direct', approved as-is) crosses from
  // its convex bend to its concave one through each corner.
  const saddle = mat && props.saddle ? props.saddle : null
  const axes = saddle ? (props.saddleCorner === 'outward' ? saddleAxesOutward(saddle) : saddleAxes(saddle)) : undefined
  // A saddle's convex rims compose the lens zoom with the bevel pull; pass the per-axis factors so
  // the painter caps the pull and the pair never folds (mirrored bands round the ends' corners).
  // The lab's zoom override scales the lens about the same centre (the contract follows it).
  const zoom = mat ? (props.zoom !== undefined ? Math.min(1.5, Math.max(0.5, props.zoom)) : mat.optics.zoom) : 1
  const contract = axes && mat ? axesContract(axes, zoom) : undefined
  // The lab's per-rim bends: eight points round the rim, replacing the axis blend (still fold-capped).
  const bends = mat && props.rimBends && props.rimBends.length === 8 ? props.rimBends : undefined
  const rimContract = bends && mat ? axesContract([1, 1] as const, zoom) : undefined
  // The corner easing (γ): leans the corners toward the across bend.
  const cornerOutward = axes && mat && props.saddleCorner === 'outward' ? SADDLE_CORNER_OUTWARD : undefined
  lens.value = mat
    ? cachedMap(`lens|${mw}x${mh}${saddle ? `|saddle-${saddle}` : ''}${bends ? '|rim' : ''}${props.zoom !== undefined ? `|z${zoom.toFixed(3)}` : ''}`, () => {
        const m = createLensMap({ width: mw, height: mh, axes: bends ? [1, 1] : axes })
        const url = toDataUrl(m.data, m.width, m.height)
        return url ? { url, extent: m.extent } : null
      })
    : null
  const bendSig = bends ? `|r${bends.map((v) => Math.round(v * 100)).join('.')}` : ''
  /* Mid-stream ANY glass's displacement map is built at half size (¼ the pixels, ≈ 4 ms instead of
     ≈ 15 on a 240 × 780 rail): the feImage stretches it over the region (`preserveAspectRatio`,
     none) and the consumed scale compensates (Maps.stretch), so the refraction reads the same
     while the box keeps changing. The shape's geometry scales with the canvas. A small glass
     streams too (a FAB extending under a rail morph: an event per frame, its three dispersion
     maps + encodes ≈ 13 ms a tick — the morph stuttered on them), and its maps dominate its
     rebuild cost, so the reduced path is about streaming, not about panels. */
  const half = streaming
  const sc = half ? 0.5 : 1
  const mwd = Math.max(4, Math.round(mw * sc))
  const mhd = Math.max(4, Math.round(mh * sc))
  const halfRadius = half ? scaleShapeRadius(radius, sc) : radius
  const halfBezel = bezel * sc
  const halfOffset = half ? ([Math.round(mapPad * sc), Math.round(mapPad * sc)] as const) : mapOffset
  const halfSig = half ? '|hs' : ''
  const key = bevel
    ? `maps|bevel|${mwd}x${mhd}|${radiusKey(halfRadius)}|${halfBezel}|${bend}|${dispersion}${saddle ? `|saddle-${saddle}` : ''}${contract ? `|c${contract[0].toFixed(3)},${contract[1].toFixed(3)}` : ''}${cornerOutward ? `|out${cornerOutward}` : ''}${bendSig}${halfSig}`
    : `maps|magnify|${mwd}x${mhd}|${radiusKey(halfRadius)}|${halfBezel}|${props.thickness}|${props.surface}|${props.minScale}|${dispersion}${halfSig}`
  const prev = maps.value
  const prevDims = { ...builtDims.value }
  const builtAtDims = { w: mwd, h: mhd }
  maps.value = cachedMap(key, (): Maps | null => {
    const profile = bevel ? systemProfile({ bezel: halfBezel, bend }) : refractionProfile({ surface: props.surface, bezel: halfBezel, thickness: props.thickness, minScale: props.minScale })
    const opts = { width: mwd, height: mhd, radius: halfRadius, bezel: halfBezel, profile, offset: halfOffset, axes: bends ? undefined : axes, contract: bends ? rimContract : contract, cornerOutward: bends ? undefined : cornerOutward, rimBends: bends } as const
    if (dispersion > 0) {
      const d = createDispersionMaps({ ...opts, amount: dispersion })
      const r = toDataUrl(d.r, d.width, d.height)
      const g = toDataUrl(d.g, d.width, d.height)
      const b = toDataUrl(d.b, d.width, d.height)
      return r && g && b ? { displacement: g, r, b, scale: d.scale, stretch: 1 / sc } : null
    }
    const map = createDisplacementMap(opts)
    const displacement = toDataUrl(map.data, map.width, map.height)
    return displacement ? { displacement, scale: map.scale, stretch: 1 / sc } : null
  })
  if (maps.value) {
    builtDims.value = builtAtDims
    builtRegion.value = { w: mw, h: mh }
    if (prev && prev.displacement !== maps.value.displacement) {
      prevMap.value = { maps: prev, w: prevDims.w, h: prevDims.h }
      swappedAt.value = performance.now()
      if (fadeTimer) clearTimeout(fadeTimer)
      fadeTimer = setTimeout(() => {
        fadeTimer = null
        fadeTick.value++
      }, FADE_MS + 10)
    } else if (!prev) {
      prevMap.value = null // the first build: nothing to fade from
    }
    if (!first) {
      buildTick.value++
      settleSoon()
    }
  }
  builtReduced = half || rimKept
  builtSize = { w, h }
}

function schedule() {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  // Mid-stream the cadence relaxes (STREAM_THROTTLE): the reduced build is cheap, but the throttle
  // tick's re-render, encode and canvas churn add up — the frames stay clear by building less.
  const throttle = builtReduced ? STREAM_THROTTLE : REBUILD_THROTTLE
  const since = performance.now() - builtAt
  if (since >= throttle) {
    build()
    return
  }
  timer = setTimeout(schedule, throttle - since)
}

onMounted(() => {
  supported.value = supportsSvgBackdropFilter()
  grain.value = cachedMap('grain|96', () => toDataUrl(createGrainTexture(96), 96, 96))
  if (!el.value) return
  // Layout size, not getBoundingClientRect(): that includes transforms, so glass inside a scaling
  // popover, a lifted lens or a tilted card would build its map at the transformed size.
  size.value = { w: el.value.offsetWidth, h: el.value.offsetHeight }
  build()
  if (typeof ResizeObserver === 'undefined') return // very old engines: keep the first-measured maps
  ro = new ResizeObserver(([entry]) => {
    if (!entry) return
    const box = entry.borderBoxSize?.[0]
    const w = Math.round(box ? box.inlineSize : entry.contentRect.width)
    const h = Math.round(box ? box.blockSize : entry.contentRect.height)
    if (w !== size.value.w || h !== size.value.h) {
      size.value = { w, h }
      schedule()
      // The settle build: once the box goes quiet after a reduced (mid-stream) build, restore the
      // full-quality maps — rim light, crisp mask and full-size displacement.
      if (streamTimer) clearTimeout(streamTimer)
      streamTimer = setTimeout(() => {
        streamTimer = null
        if (builtReduced) schedule()
      }, STREAM_SETTLE_MS)
    }
  })
  ro.observe(el.value)
  watchCorners(el.value)
})

/**
 * `auto` radius: corners can change without a resize (a selected segment of a connected button
 * group morphs to round, a selected round toggle to square), which the size observer never sees.
 * Watch the glass and its host (a layer inherits the host's corners) for the attribute changes that
 * restyle them and for the end of a corner transition, and rebuild once the computed corners differ
 * from the ones the maps were built for. Mid-transition the maps keep the old corners; the end
 * settles them.
 */
let mo: MutationObserver | null = null
let host: HTMLElement | null = null
function onCornerTransition(e: TransitionEvent) {
  if (e.propertyName.endsWith('radius')) checkCorners()
}
function checkCorners() {
  if (props.radius !== 'auto' || !el.value) return
  const { w, h } = size.value
  if (radiusKey(clampShapeRadius(radiusPx(w, h), w, h)) !== builtRadius) schedule()
}
function watchCorners(node: HTMLElement) {
  if (typeof MutationObserver === 'undefined') return
  host = node.parentElement
  mo = new MutationObserver(checkCorners)
  // Its own style is not watched: WGlass writes it (a material's tween does every frame).
  mo.observe(node, { attributes: true, attributeFilter: ['class'] })
  if (host) mo.observe(host, { attributes: true, attributeFilter: ['class', 'style', 'data-pressed'] })
  for (const t of [node, host]) t?.addEventListener('transitionend', onCornerTransition)
}
onBeforeUnmount(() => {
  ro?.disconnect()
  mo?.disconnect()
  for (const t of [el.value, host]) t?.removeEventListener('transitionend', onCornerTransition)
  if (timer) clearTimeout(timer)
  if (settleTimer) clearTimeout(settleTimer)
  if (fadeTimer) clearTimeout(fadeTimer)
  if (streamTimer) clearTimeout(streamTimer)
  stopTween()
})
watch(
  () => [props.radius, props.bezel, props.bend, props.thickness, props.surface, props.fallback, props.minScale, props.dispersion, props.feather, props.edge, props.saddle, props.saddleCorner, props.rimBends, props.zoom, resolved.value === null, resolved.value?.dispersion, resolved.value?.optics.zoom],
  schedule,
)

/** The feathered outline as mask declarations, `size` px at `at` px from the masked box's corner. */
function maskStyle(url: string, at: number, size?: { w: number; h: number }) {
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

const style = computed(() => ({
  // `auto`: the element's own border-radius (a glass layer inherits its host's) is left alone.
  '--wk-glass-radius': props.radius === 'auto' ? undefined : `${props.radius}px`,
  '--wk-glass-blur': `${blurNow.value}px`,
  '--wk-glass-specular': String(live.value ? live.value.rim * 0.6 : props.specular),
  // Layered, the element itself must not filter: a backdrop filter makes it the backdrop root of the
  // inner layer, which would then see nothing behind the glass.
  backdropFilter: layered.value ? 'none' : useRefraction.value ? `url(#${filterId.value})` : undefined,
  ...(mask.value && !layered.value ? maskStyle(mask.value, 0) : {}),
}))

/** The oversized refraction layer (layered): the glass's box grown by `pad` on every side. */
const backdropStyle = computed(() => ({
  // Its reach, as a variable its CSS places it with: a shape cut out of the lens (WMenu's morph) moves
  // it back with variables of the lens's own, which no re-render here can undo mid-motion.
  '--_reach': `${pad.value}px`,
  backdropFilter: `url(#${filterId.value})`,
  ...(mask.value || shape.value ? maskStyle((mask.value ?? shape.value)!, pad.value, size.value) : {}),
}))
/** Where the glass's own box starts inside the filter region. */
/** The rim light over the wash: its map, at the strength `specular` asks for. */
const rimStyle = computed(() => (rim.value ? { backgroundImage: `url(${rim.value})`, opacity: String(Math.round(rimNow.value * 1000) / 1000) } : undefined))
/** The previous rim map, fading out under the new one (the same clock as the map fade). */
const prevRimStyle = computed(() => {
  const url = prevRim.value
  if (!url || fadeT.value >= 1 || !rim.value) return null
  return { backgroundImage: `url(${url})`, opacity: String(Math.round(rimNow.value * 1000) / 1000 * (1 - fadeT.value)) }
})
/** The fade's progress (0 = the previous map, 1 = the new one): time since the swap, re-read per
 * render — a resize streams renders, so the fade tracks the animation. Frozen past its end (nothing
 * re-renders), where it holds at 1: the plain chain's result. */
const fadeT = computed(() => {
  fadeTick.value // a dependency: the end-of-fade bump re-reads the clock
  if (!prevMap.value || !maps.value) return 1
  return Math.min(1, Math.max(0, (performance.now() - swappedAt.value) / FADE_MS))
})
/** The previous map's feImage placement: stretched onto the current region (its own canvas grown by
 * its own pad — both canvases keep the shape proportional), so the blend mixes two maps that both
 * describe the current box, the old geometry easing onto the new one. */
const fadeStyle = computed(() => {
  const prev = prevMap.value
  if (!prev || !maps.value || fadeT.value >= 1) return null
  return { url: prev.maps.displacement, x: layered.value ? undefined : -pad.value, y: layered.value ? undefined : -pad.value, w: builtRegion.value.w, h: builtRegion.value.h }
})
/** The bevel's filter scale this frame: a material's signed bend (convex in, concave out). */
const bevelScale = computed(() => (maps.value ? maps.value.scale * maps.value.stretch * (live.value ? live.value.bend : 1) * props.refraction + (settle.value ? 0.001 : 0) : 0))
// The lab's zoom override, as a plain ref (the props destructure hides the props object from the template's helper scope).
const zoomOverride = computed(() => (props.zoom !== undefined ? Math.min(1.5, Math.max(0.5, props.zoom)) / (resolved.value?.optics.zoom ?? 1) : 1))
/** The lens's filter scale this frame (materials): magnifies above zoom 1, minifies below. */
const lensScaleNow = computed(() => (lens.value && live.value ? lensScale(lens.value.extent, live.value.zoom * zoomOverride.value) * props.refraction + (settle.value ? 0.001 : 0) : 0))
/** The material's classes: finish, curvature, thickness (the shadow) and clarity (the wash). */
const materialClasses = computed(() => {
  const spec = resolved.value?.spec
  return spec
    ? ['wk-glass--material', `wk-glass--finish-${spec.finish}`, `wk-glass--curve-${spec.curvature}`, `wk-glass--depth-${spec.thickness}`, `wk-glass--clarity-${spec.clarity}`]
    : []
})
const sheenStyle = computed(() => ({ opacity: String(Math.round((live.value?.sheen ?? 0) * 1000) / 1000) }))
const grainStyle = computed(() => ({ opacity: String(Math.round((live.value?.grain ?? 0) * 1000) / 1000), backgroundImage: grain.value ? `url(${grain.value})` : undefined }))

/* Dispersion: one displacement per channel, each kept to its own channel, then added back up. */
const channels = [
  { key: 'r', matrix: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0' },
  { key: 'g', matrix: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0' },
  { key: 'b', matrix: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0' },
] as const
</script>

<template>
  <component
    :is="as"
    ref="el"
    :class="['wk-glass', `wk-glass--${tint}`, { 'wk-glass--refraction': useRefraction, 'wk-glass--layered': layered, 'wk-glass--lit': rim !== null }, materialClasses]"
    :style="style"
  >
    <span v-if="layered" class="wk-glass__lens" aria-hidden="true"><span class="wk-glass__backdrop" :data-pad="pad" :style="backdropStyle" /></span>
    <svg v-if="useRefraction && maps" class="wk-glass__defs" aria-hidden="true" focusable="false" color-interpolation-filters="sRGB">
      <!-- Layered, the region starts at the (already padded) backdrop layer's origin; the element
           path pads here: it must include the reach past the box (see `pad`), or the snapshot's
           transparent edge mixes into the rim while the glass resizes. -->
      <filter :id="filterId" :x="layered ? 0 : -pad" :y="layered ? 0 : -pad" :width="builtRegion.w" :height="builtRegion.h" filterUnits="userSpaceOnUse">
        <feGaussianBlur in="SourceGraphic" :stdDeviation="blurNow" result="blurred" />
        <!-- The whole-surface lens (materials): zooms the frosted backdrop about the centre. -->
        <template v-if="lens">
          <feImage :href="lens.url" :x="feImageAt" :y="feImageAt" :width="builtRegion.w" :height="builtRegion.h" result="lens" preserveAspectRatio="none" />
          <feDisplacementMap in="blurred" in2="lens" :scale="lensScaleNow" xChannelSelector="R" yChannelSelector="G" result="zoomed" />
        </template>
        <template v-if="maps.r && maps.b">
          <template v-for="c in channels" :key="c.key">
            <feImage
              :href="c.key === 'r' ? maps.r : c.key === 'b' ? maps.b : maps.displacement"
              :x="feImageAt"
              :y="feImageAt"
              :width="builtRegion.w"
              :height="builtRegion.h"
              :result="`map-${c.key}`"
              preserveAspectRatio="none"
            />
            <feDisplacementMap :in="lens ? 'zoomed' : 'blurred'" :in2="`map-${c.key}`" :scale="bevelScale" xChannelSelector="R" yChannelSelector="G" :result="`shift-${c.key}`" />
            <feColorMatrix :in="`shift-${c.key}`" type="matrix" :values="c.matrix" :result="`only-${c.key}`" />
          </template>
          <feComposite in="only-r" in2="only-g" operator="arithmetic" k2="1" k3="1" result="rg" />
          <feComposite in="rg" in2="only-b" operator="arithmetic" k2="1" k3="1" result="refracted" />
        </template>
        <template v-else>
          <feImage :href="maps.displacement" :x="feImageAt" :y="feImageAt" :width="builtRegion.w" :height="builtRegion.h" result="map" preserveAspectRatio="none" />
          <!-- The fade: the previous map (stretched onto this region) rules at the swap and yields
               to the new one over FADE_MS, so a rebuild during a resize enters where the old one was
               — the rim eases onto the new geometry instead of jumping (§29). -->
          <feImage v-if="fadeStyle" :href="fadeStyle.url" :x="fadeStyle.x" :y="fadeStyle.y" :width="fadeStyle.w" :height="fadeStyle.h" result="map-prev" preserveAspectRatio="none" />
          <feComposite v-if="fadeStyle" in="map" in2="map-prev" operator="arithmetic" :k2="String(fadeT)" :k3="String(1 - fadeT)" result="map-blended" />
          <feDisplacementMap :in="lens ? 'zoomed' : 'blurred'" :in2="fadeStyle ? 'map-blended' : 'map'" :scale="bevelScale" xChannelSelector="R" yChannelSelector="G" result="refracted" />
        </template>
        <feColorMatrix in="refracted" type="saturate" :values="String(saturateNow)" />
      </filter>
    </svg>
    <template v-if="resolved">
      <span class="wk-glass__sheen" aria-hidden="true" :style="sheenStyle" />
      <span class="wk-glass__grain" aria-hidden="true" :style="grainStyle" />
    </template>
    <span v-if="prevRimStyle" class="wk-glass__rim" aria-hidden="true" :style="prevRimStyle" />
    <span v-if="rimStyle" class="wk-glass__rim" aria-hidden="true" :style="rimStyle" />
    <component :is="contentTag" class="wk-glass__content"><slot /></component>
  </component>
</template>
