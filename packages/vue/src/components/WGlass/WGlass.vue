<script setup lang="ts">
/**
 * WGlass — a "Liquid Glass" surface with real refraction.
 *
 * Chromium: a physically-based displacement map (Snell's law, see @wavekit/core/glass) is
 * rendered into an SVG filter and applied with `backdrop-filter: url(#…)`, plus a rim-light
 * specular highlight. Other engines (Safari, Firefox) get a high-quality frosted fallback:
 * blur + saturation + specular rim via box-shadows. Maps rebuild only when the size changes
 * (debounced with ResizeObserver); `refraction` animates cheaply via the filter scale.
 *
 * Edge controls (iOS 26 study, docs/Knowledge/liquid-glass.md): `minScale` (how hard the rim may
 * squeeze the backdrop), `dispersion` (red/blue split in the outer band of the rim) and `feather`
 * (a soft outline instead of a one-pixel cut, with the highlight peaking just inside it).
 */
import {
  createDispersionMaps,
  createDisplacementMap,
  createEdgeMask,
  createSpecularMap,
  refractionProfile,
  supportsSvgBackdropFilter,
  type GlassSurface,
} from '@wavekit/core'
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

defineOptions({ name: 'WGlass' })

const props = withDefaults(
  defineProps<{
    as?: string
    /** Corner radius in px. Use a large value for capsules. */
    radius?: number
    /** Width of the curved bezel in px. */
    bezel?: number
    /** Glass thickness in px (strength of the bend). */
    thickness?: number
    /** 0 … 1.5 multiplier on the physical refraction. */
    refraction?: number
    /** Backdrop blur in px, applied before refraction. */
    blur?: number
    /** Specular highlight opacity 0 … 1. */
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
  }>(),
  {
    as: 'div',
    radius: 24,
    bezel: 18,
    thickness: 28,
    refraction: 1,
    blur: 2,
    specular: 0.5,
    surface: 'convex-squircle',
    tint: 'light',
    minScale: 0.25,
    dispersion: 0,
    feather: 0,
  },
)
defineSlots<{ default?: () => unknown }>()

const filterId = `wk-glass-${useId()}`
const el = ref<HTMLElement | null>(null)
const size = ref({ w: 0, h: 0 })
interface Maps {
  /** The plain map, or green's when dispersing. */
  displacement: string
  /** Red's and blue's maps (dispersion only). */
  r?: string
  b?: string
  specular: string
  scale: number
}
const maps = ref<Maps | null>(null)
/** The feathered outline (a mask image), independent of the refraction path. */
const mask = ref<string | null>(null)
const supported = ref(false)
const useRefraction = computed(() => supported.value && !props.fallback && maps.value !== null)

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

function buildMask(w: number, h: number) {
  if (props.feather <= 0 || w < 4 || h < 4) {
    mask.value = null
    return
  }
  const radius = Math.min(props.radius, w / 2, h / 2)
  mask.value = toDataUrl(createEdgeMask({ width: w, height: h, radius, feather: props.feather }), Math.round(w), Math.round(h))
}

function build() {
  const { w, h } = size.value
  buildMask(w, h)
  if (!supported.value || props.fallback || w < 4 || h < 4) {
    maps.value = null // drop stale (large) data-URL maps — they no longer match the surface
    return
  }
  const radius = Math.min(props.radius, w / 2, h / 2)
  const bezel = Math.min(props.bezel, w / 2, h / 2)
  const profile = refractionProfile({ surface: props.surface, bezel, thickness: props.thickness, minScale: props.minScale })
  const opts = { width: w, height: h, radius, bezel, profile }
  // A feathered outline fades its outer ~1.5 feather px in: the highlight peaks there, not on the edge pixel.
  const soften = props.feather > 0 ? Math.max(1, props.feather * 2) : 0
  const specular = toDataUrl(createSpecularMap({ width: w, height: h, radius, bezel, intensity: 1, soften }), Math.round(w), Math.round(h))
  if (props.dispersion > 0) {
    const d = createDispersionMaps({ ...opts, amount: props.dispersion })
    const r = toDataUrl(d.r, d.width, d.height)
    const g = toDataUrl(d.g, d.width, d.height)
    const b = toDataUrl(d.b, d.width, d.height)
    maps.value = r && g && b && specular ? { displacement: g, r, b, specular, scale: d.scale } : null
    return
  }
  const map = createDisplacementMap(opts)
  const displacement = toDataUrl(map.data, map.width, map.height)
  maps.value = displacement && specular ? { displacement, specular, scale: map.scale } : null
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
watch(() => [props.radius, props.bezel, props.thickness, props.surface, props.fallback, props.minScale, props.dispersion, props.feather], schedule)

const style = computed(() => ({
  '--wk-glass-radius': `${props.radius}px`,
  '--wk-glass-blur': `${props.blur}px`,
  '--wk-glass-specular': String(props.specular),
  backdropFilter: useRefraction.value ? `url(#${filterId})` : undefined,
  ...(mask.value
    ? { maskImage: `url(${mask.value})`, WebkitMaskImage: `url(${mask.value})`, maskSize: '100% 100%', WebkitMaskSize: '100% 100%', maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat' }
    : {}),
}))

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
    :class="['wk-glass', `wk-glass--${tint}`, { 'wk-glass--refraction': useRefraction }]"
    :style="style"
  >
    <svg v-if="useRefraction && maps" class="wk-glass__defs" aria-hidden="true" focusable="false" color-interpolation-filters="sRGB">
      <filter :id="filterId" x="0" y="0" :width="size.w" :height="size.h" filterUnits="userSpaceOnUse">
        <feGaussianBlur in="SourceGraphic" :stdDeviation="blur" result="blurred" />
        <template v-if="maps.r && maps.b">
          <template v-for="c in channels" :key="c.key">
            <feImage
              :href="c.key === 'r' ? maps.r : c.key === 'b' ? maps.b : maps.displacement"
              x="0"
              y="0"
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
          <feImage :href="maps.displacement" x="0" y="0" :width="size.w" :height="size.h" result="map" preserveAspectRatio="none" />
          <feDisplacementMap in="blurred" in2="map" :scale="maps.scale * refraction" xChannelSelector="R" yChannelSelector="G" result="refracted" />
        </template>
        <feColorMatrix in="refracted" type="saturate" values="1.6" result="vivid" />
        <feImage :href="maps.specular" x="0" y="0" :width="size.w" :height="size.h" result="spec" preserveAspectRatio="none" />
        <feComponentTransfer in="spec" result="specFaded">
          <feFuncA type="linear" :slope="specular" />
        </feComponentTransfer>
        <feBlend in="specFaded" in2="vivid" mode="screen" />
      </filter>
    </svg>
    <div class="wk-glass__content"><slot /></div>
  </component>
</template>
