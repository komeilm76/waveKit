<script setup lang="ts">
/**
 * WGlass — a "Liquid Glass" surface with real refraction.
 *
 * Chromium: a physically-based displacement map (Snell's law, see @wavekit/core/glass) is
 * rendered into an SVG filter and applied with `backdrop-filter: url(#…)`, plus a rim-light
 * specular highlight. Other engines (Safari, Firefox) get a high-quality frosted fallback:
 * blur + saturation + specular rim via box-shadows. Maps rebuild only when the size changes
 * (debounced with ResizeObserver); `refraction` animates cheaply via the filter scale.
 */
import {
  createDisplacementMap,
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
  }>(),
  { as: 'div', radius: 24, bezel: 18, thickness: 28, refraction: 1, blur: 2, specular: 0.5, surface: 'convex-squircle', tint: 'light' },
)
defineSlots<{ default?: () => unknown }>()

const filterId = `wk-glass-${useId()}`
const el = ref<HTMLElement | null>(null)
const size = ref({ w: 0, h: 0 })
const maps = ref<{ displacement: string; specular: string; scale: number } | null>(null)
const supported = ref(false)
const useRefraction = computed(() => supported.value && !props.fallback && maps.value !== null)

let ro: ResizeObserver | null = null
let timer: ReturnType<typeof setTimeout> | null = null

function toDataUrl(data: Uint8ClampedArray, w: number, h: number): string | null {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const image = ctx.createImageData(w, h)
  image.data.set(data)
  ctx.putImageData(image, 0, 0)
  return canvas.toDataURL()
}

function build() {
  const { w, h } = size.value
  if (!supported.value || props.fallback || w < 4 || h < 4) return
  const radius = Math.min(props.radius, w / 2, h / 2)
  const bezel = Math.min(props.bezel, w / 2, h / 2)
  const profile = refractionProfile({ surface: props.surface, bezel, thickness: props.thickness })
  const map = createDisplacementMap({ width: w, height: h, radius, bezel, profile })
  const displacement = toDataUrl(map.data, map.width, map.height)
  const specular = toDataUrl(createSpecularMap({ width: w, height: h, radius, bezel, intensity: 1 }), map.width, map.height)
  maps.value = displacement && specular ? { displacement, specular, scale: map.scale } : null
}

function schedule() {
  if (timer) clearTimeout(timer)
  timer = setTimeout(build, 60)
}

onMounted(() => {
  supported.value = supportsSvgBackdropFilter()
  if (!el.value) return
  const r = el.value.getBoundingClientRect()
  size.value = { w: Math.round(r.width), h: Math.round(r.height) }
  build()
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
watch(() => [props.radius, props.bezel, props.thickness, props.surface, props.fallback], schedule)

const style = computed(() => ({
  '--wk-glass-radius': `${props.radius}px`,
  '--wk-glass-blur': `${props.blur}px`,
  '--wk-glass-specular': String(props.specular),
  backdropFilter: useRefraction.value ? `url(#${filterId})` : undefined,
}))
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
        <feImage :href="maps.displacement" x="0" y="0" :width="size.w" :height="size.h" result="map" preserveAspectRatio="none" />
        <feDisplacementMap in="blurred" in2="map" :scale="maps.scale * refraction" xChannelSelector="R" yChannelSelector="G" result="refracted" />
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

<style>
@layer wavekit.components {
  .wk-glass {
    position: relative;
    border-radius: var(--wk-glass-radius);
    isolation: isolate;
    color: var(--wk-color-on-surface);
    /* Fallback frosted glass: blur + saturation + rim light */
    backdrop-filter: blur(calc(var(--wk-glass-blur) + 10px)) saturate(180%) brightness(1.05);
    -webkit-backdrop-filter: blur(calc(var(--wk-glass-blur) + 10px)) saturate(180%) brightness(1.05);
    box-shadow:
      inset 0 1px 0 0 rgb(255 255 255 / calc(var(--wk-glass-specular) * 1)),
      inset 0 -1px 0 0 rgb(255 255 255 / calc(var(--wk-glass-specular) * 0.3)),
      inset 0 0 0 1px rgb(255 255 255 / calc(var(--wk-glass-specular) * 0.35)),
      0 10px 30px -10px rgb(0 0 0 / 0.35);
  }
  .wk-glass--light { background-color: rgb(255 255 255 / 0.12); }
  .wk-glass--dark { background-color: rgb(0 0 0 / 0.22); color: #fff; }
  .wk-glass--refraction { -webkit-backdrop-filter: none; }
  .wk-glass__defs { position: absolute; inline-size: 0; block-size: 0; overflow: hidden; }
  .wk-glass__content { position: relative; z-index: 1; }
}
</style>
