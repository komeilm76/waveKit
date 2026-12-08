<script setup lang="ts">
/**
 * WGlassMagnifier — a draggable glass loupe over any content. The lens is a thick
 * convex-circle WGlass, so on Chromium the content beneath genuinely bends toward the rim
 * (Snell's law); elsewhere it is a frosted lens. Decorative-plus: drag with mouse/touch/pen,
 * or focus it and use the arrow keys (Shift = larger steps). Position is `v-model:position`.
 */
import { clamp } from '@wavekit/core'
import { computed, ref } from 'vue'
import WGlass from '../WGlass/WGlass.vue'

defineOptions({ name: 'WGlassMagnifier' })

const props = withDefaults(defineProps<{ size?: number; refraction?: number; label?: string }>(), {
  size: 160,
  refraction: 1.2,
  label: 'Magnifier — drag or use arrow keys to move',
})
const position = defineModel<{ x: number; y: number }>('position', { default: () => ({ x: 24, y: 24 }) })
defineSlots<{ default?: () => unknown }>()

const area = ref<HTMLElement | null>(null)
const dragging = ref(false)
let grab = { x: 0, y: 0 }

function bounds() {
  const w = area.value?.clientWidth || props.size
  const h = area.value?.clientHeight || props.size
  return { maxX: Math.max(0, w - props.size), maxY: Math.max(0, h - props.size) }
}
function moveTo(x: number, y: number) {
  const { maxX, maxY } = bounds()
  position.value = { x: clamp(x, 0, maxX), y: clamp(y, 0, maxY) }
}
function onPointerDown(e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  dragging.value = true
  grab = { x: e.clientX - position.value.x, y: e.clientY - position.value.y }
  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
}
function onPointerMove(e: PointerEvent) {
  if (dragging.value) moveTo(e.clientX - grab.x, e.clientY - grab.y)
}
function onPointerUp() {
  dragging.value = false
}
function onKeydown(e: KeyboardEvent) {
  const step = e.shiftKey ? 40 : 8
  const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
  if (!d) return
  e.preventDefault()
  moveTo(position.value.x + d[0]!, position.value.y + d[1]!)
}
const lensStyle = computed(() => ({
  inlineSize: `${props.size}px`,
  blockSize: `${props.size}px`,
  transform: `translate3d(${position.value.x}px, ${position.value.y}px, 0)`,
}))
</script>

<template>
  <div ref="area" class="wk-glass-magnifier">
    <slot />
    <div
      :class="['wk-glass-magnifier__lens', { 'wk-glass-magnifier__lens--dragging': dragging }]"
      :style="lensStyle"
      role="button"
      tabindex="0"
      :aria-label="label"
      aria-roledescription="draggable"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @keydown="onKeydown"
    >
      <WGlass
        class="wk-glass-magnifier__glass"
        surface="convex-circle"
        :radius="size / 2"
        :bezel="size * 0.45"
        :thickness="size * 0.4"
        :refraction="refraction"
        :blur="0"
        :specular="0.6"
        tint="none"
      />
    </div>
  </div>
</template>

<style>
@layer wavekit.components {
  .wk-glass-magnifier { position: relative; overflow: hidden; }
  .wk-glass-magnifier__lens {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: 0;
    border-radius: 50%;
    cursor: grab;
    touch-action: none;
    will-change: transform;
  }
  .wk-glass-magnifier__lens:dir(rtl) { inset-inline-start: auto; left: 0; }
  .wk-glass-magnifier__lens--dragging { cursor: grabbing; }
  .wk-glass-magnifier__lens:focus-visible { outline: 3px solid var(--wk-color-primary); outline-offset: 4px; }
  .wk-glass-magnifier__glass.wk-glass {
    inline-size: 100%;
    block-size: 100%;
    transition: scale var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial);
  }
  .wk-glass-magnifier__lens--dragging .wk-glass-magnifier__glass.wk-glass { scale: 1.06; }
}
</style>
