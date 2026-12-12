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
 * `radius="auto"` reads the element's own computed corner radius when the maps are built, so glass
 * used as a component's background layer (`.wk-glass-layer`, `border-radius: inherit`) follows the
 * theme's roundness. Maps are shared between surfaces of the same geometry (a cache of data URLs),
 * so a row of identical glass buttons builds them once. Content on this glass does not follow the
 * site-wide glass switch (glass inside glass refracts only the panel).
 */
import {
  createDispersionMaps,
  createDisplacementMap,
  createEdgeMask,
  bevelBand,
  createRimLightMap,
  refractionProfile,
  systemProfile,
  supportsSvgBackdropFilter,
  type GlassSurface,
} from '@wavekit/core'
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { provideGlassSurface } from '../../composables/useGlass.ts'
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
  },
)
defineSlots<{ default?: () => unknown }>()
provideGlassSurface(() => true)

/** Phrasing elements (e.g. a glass layer inside a `<button>`) cannot hold a `<div>`. */
const PHRASING = new Set(['span', 'a', 'button', 'label', 'em', 'strong', 'small', 'b', 'i', 'q', 'abbr', 'cite', 'code', 'mark', 's', 'u', 'sub', 'sup', 'time', 'output'])
const contentTag = computed(() => (PHRASING.has(props.as) ? 'span' : 'div'))

const filterId = `wk-glass-${useId()}`
const el = ref<HTMLElement | null>(null)
const size = ref({ w: 0, h: 0 })
interface Maps {
  /** The plain map, or green's when dispersing. */
  displacement: string
  /** Red's and blue's maps (dispersion only). */
  r?: string
  b?: string
  scale: number
}
const maps = ref<Maps | null>(null)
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
/** The bevel's refraction runs on an inner layer (the wash above it, the shadow outside it). */
const layered = computed(() => useRefraction.value && props.edge === 'bevel')
/**
 * How far the inner layer reaches past the glass (px): the blur's reach (3 σ), so the blur near the
 * edge reads the real backdrop instead of transparent pixels (a dark, washed-out fringe). The bevel
 * samples inward, so the refraction itself never reads outside the glass.
 */
const pad = computed(() => (layered.value ? Math.ceil(3 * Math.max(0, props.blur)) + 1 : 0))

let ro: ResizeObserver | null = null
let timer: ReturnType<typeof setTimeout> | null = null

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

/** The corner radius in px: the prop, or (`auto`) the element's computed top-start corner. */
function radiusPx(w: number, h: number): number {
  if (props.radius !== 'auto') return props.radius
  const raw = el.value ? getComputedStyle(el.value).borderStartStartRadius || getComputedStyle(el.value).borderTopLeftRadius : ''
  const first = raw.split(' ')[0] ?? ''
  const n = parseFloat(first)
  if (!Number.isFinite(n)) return 0
  return first.endsWith('%') ? (n / 100) * Math.min(w, h) : n
}

function buildMask(w: number, h: number, r: number) {
  if (props.feather <= 0 || w < 4 || h < 4) {
    mask.value = null
    return
  }
  const radius = Math.min(r, w / 2, h / 2)
  mask.value = cachedMap(`mask|${w}x${h}|${radius}|${props.feather}`, () => toDataUrl(createEdgeMask({ width: w, height: h, radius, feather: props.feather }), Math.round(w), Math.round(h)))
}

function build() {
  const { w, h } = size.value
  const r = radiusPx(w, h)
  buildMask(w, h, r)
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  shape.value =
    w >= 1 && h >= 1
      ? `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" rx="${rr}" ry="${rr}"/></svg>`)}`
      : null
  const radius = Math.min(r, w / 2, h / 2)
  const bezel = Math.max(0, Math.min(props.bezel === 'auto' ? bevelBand(w, h) : props.bezel, w / 2, h / 2))
  // A feathered outline fades its outer ~1.5 feather px in: the light peaks there, not on the edge pixel.
  const hairlineAt = props.feather > 0 ? Math.max(1, props.feather * 2) : 0
  // The rim light at the screen's density (up to 2×): a 1× map smears the line on dense screens.
  const res = Math.min(2, Math.max(1, Math.ceil(window.devicePixelRatio || 1)))
  rim.value =
    w >= 4 && h >= 4
      ? cachedMap(`rim|${w}x${h}|${radius}|${bezel}|${hairlineAt}|${res}`, () =>
          toDataUrl(createRimLightMap({ width: w, height: h, radius, bezel, hairlineAt, resolution: res }), Math.round(w * res), Math.round(h * res)),
        )
      : null
  if (!supported.value || props.fallback || w < 4 || h < 4) {
    maps.value = null // drop stale (large) data-URL maps — they no longer match the surface
    return
  }
  const bevel = props.edge === 'bevel'
  const key = bevel
    ? `maps|bevel|${w}x${h}|${radius}|${bezel}|${props.bend}|${props.dispersion}`
    : `maps|magnify|${w}x${h}|${radius}|${bezel}|${props.thickness}|${props.surface}|${props.minScale}|${props.dispersion}`
  maps.value = cachedMap(key, (): Maps | null => {
    const profile = bevel ? systemProfile({ bezel, bend: props.bend }) : refractionProfile({ surface: props.surface, bezel, thickness: props.thickness, minScale: props.minScale })
    const opts = { width: w, height: h, radius, bezel, profile } as const
    if (props.dispersion > 0) {
      const d = createDispersionMaps({ ...opts, amount: props.dispersion })
      const r = toDataUrl(d.r, d.width, d.height)
      const g = toDataUrl(d.g, d.width, d.height)
      const b = toDataUrl(d.b, d.width, d.height)
      return r && g && b ? { displacement: g, r, b, scale: d.scale } : null
    }
    const map = createDisplacementMap(opts)
    const displacement = toDataUrl(map.data, map.width, map.height)
    return displacement ? { displacement, scale: map.scale } : null
  })
}

function schedule() {
  if (timer) clearTimeout(timer)
  timer = setTimeout(build, 60)
}

onMounted(() => {
  supported.value = supportsSvgBackdropFilter()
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
    }
  })
  ro.observe(el.value)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  if (timer) clearTimeout(timer)
})
watch(() => [props.radius, props.bezel, props.bend, props.thickness, props.surface, props.fallback, props.minScale, props.dispersion, props.feather, props.edge], schedule)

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
  '--wk-glass-blur': `${props.blur}px`,
  '--wk-glass-specular': String(props.specular),
  // Layered, the element itself must not filter: a backdrop filter makes it the backdrop root of the
  // inner layer, which would then see nothing behind the glass.
  backdropFilter: layered.value ? 'none' : useRefraction.value ? `url(#${filterId})` : undefined,
  ...(mask.value && !layered.value ? maskStyle(mask.value, 0) : {}),
}))

/** The oversized refraction layer (layered): the glass's box grown by `pad` on every side. */
const backdropStyle = computed(() => ({
  inset: `${-pad.value}px`,
  backdropFilter: `url(#${filterId})`,
  ...(mask.value || shape.value ? maskStyle((mask.value ?? shape.value)!, pad.value, size.value) : {}),
}))
/** Where the glass's own box starts inside the filter region. */
const offset = computed(() => pad.value)
/** The rim light over the wash: its map, at the strength `specular` asks for. */
const rimStyle = computed(() => (rim.value ? { backgroundImage: `url(${rim.value})`, opacity: String(Math.min(1, Math.max(0, props.specular) * 1.6)) } : undefined))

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
    :class="['wk-glass', `wk-glass--${tint}`, { 'wk-glass--refraction': useRefraction, 'wk-glass--layered': layered, 'wk-glass--lit': rim !== null }]"
    :style="style"
  >
    <span v-if="layered" class="wk-glass__lens" aria-hidden="true"><span class="wk-glass__backdrop" :data-pad="pad" :style="backdropStyle" /></span>
    <svg v-if="useRefraction && maps" class="wk-glass__defs" aria-hidden="true" focusable="false" color-interpolation-filters="sRGB">
      <filter :id="filterId" x="0" y="0" :width="size.w + 2 * offset" :height="size.h + 2 * offset" filterUnits="userSpaceOnUse">
        <feGaussianBlur in="SourceGraphic" :stdDeviation="blur" result="blurred" />
        <template v-if="maps.r && maps.b">
          <template v-for="c in channels" :key="c.key">
            <feImage
              :href="c.key === 'r' ? maps.r : c.key === 'b' ? maps.b : maps.displacement"
              :x="offset"
              :y="offset"
              :width="size.w"
              :height="size.h"
              :result="`map-${c.key}`"
              preserveAspectRatio="none"
            />
            <feDisplacementMap in="blurred" :in2="`map-${c.key}`" :scale="maps.scale * refraction" xChannelSelector="R" yChannelSelector="G" :result="`shift-${c.key}`" />
            <feColorMatrix :in="`shift-${c.key}`" type="matrix" :values="c.matrix" :result="`only-${c.key}`" />
          </template>
          <feComposite in="only-r" in2="only-g" operator="arithmetic" k2="1" k3="1" result="rg" />
          <feComposite in="rg" in2="only-b" operator="arithmetic" k2="1" k3="1" result="refracted" />
        </template>
        <template v-else>
          <feImage :href="maps.displacement" :x="offset" :y="offset" :width="size.w" :height="size.h" result="map" preserveAspectRatio="none" />
          <feDisplacementMap in="blurred" in2="map" :scale="maps.scale * refraction" xChannelSelector="R" yChannelSelector="G" result="refracted" />
        </template>
        <feColorMatrix in="refracted" type="saturate" values="1.6" />
      </filter>
    </svg>
    <span v-if="rimStyle" class="wk-glass__rim" aria-hidden="true" :style="rimStyle" />
    <component :is="contentTag" class="wk-glass__content"><slot /></component>
  </component>
</template>
