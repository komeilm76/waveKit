<script setup lang="ts">
/**
 * WSlider — single-value slider (WAI-ARIA slider pattern).
 *
 * - Pointer: press anywhere on the track to jump, then drag (pointer capture keeps tracking
 *   outside the element). Touch uses `touch-action: pan-y` so vertical page scroll still works.
 * - The thumb squashes into a pill while dragging (shape morph on a spatial spring) and a
 *   value bubble pops up above the finger, where it is not hidden by the thumb.
 * - Keyboard: arrows ±step, PageUp/PageDown ±10 %, Home/End min/max. RTL aware.
 * - Haptic tick on step changes for touch (where supported).
 */
import { clamp } from '@wavekit/core'
import { computed, ref, useId } from 'vue'

// class/style go on the root; everything else (aria-label, data-*, listeners) on the thumb, which is
// the element with role="slider" — a slider without a visible `label` needs `aria-label` there.
defineOptions({ name: 'WSlider', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    min?: number
    max?: number
    step?: number
    label?: string
    disabled?: boolean
    /** Show the value bubble while interacting. */
    bubble?: boolean
    /** Show tick marks for each step (only when there are ≤ 20 steps). */
    ticks?: boolean
    format?: (value: number) => string
    name?: string
  }>(),
  { min: 0, max: 100, step: 1, bubble: true, label: undefined, format: undefined, name: undefined },
)
const model = defineModel<number>({ default: 0 })
const emit = defineEmits<{ change: [value: number] }>()

const uid = useId()
const track = ref<HTMLElement | null>(null)
const dragging = ref(false)
const focused = ref(false)
const pointerType = ref('')

const range = computed(() => Math.max(props.max - props.min, Number.EPSILON))
const value = computed(() => clamp(model.value, props.min, props.max))
const percent = computed(() => ((value.value - props.min) / range.value) * 100)
const display = computed(() => (props.format ? props.format(value.value) : String(value.value)))
const tickCount = computed(() => {
  const n = Math.round(range.value / props.step)
  return props.ticks && n <= 20 ? n : 0
})

function snap(v: number): number {
  const stepped = Math.round((v - props.min) / props.step) * props.step + props.min
  const decimals = (String(props.step).split('.')[1] ?? '').length
  return clamp(Number(stepped.toFixed(decimals)), props.min, props.max)
}
function set(v: number) {
  const next = snap(v)
  if (next === model.value) return
  model.value = next
  if (pointerType.value === 'touch') navigator.vibrate?.(4)
}

function fromPointer(e: PointerEvent) {
  const el = track.value
  if (!el) return
  const r = el.getBoundingClientRect()
  const rtl = getComputedStyle(el).direction === 'rtl'
  let ratio = r.width ? (e.clientX - r.left) / r.width : 0
  if (rtl) ratio = 1 - ratio
  set(props.min + clamp(ratio, 0, 1) * range.value)
}

function onDown(e: PointerEvent) {
  if (props.disabled || e.button > 0) return
  pointerType.value = e.pointerType
  dragging.value = true
  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  ;(e.currentTarget as HTMLElement).querySelector<HTMLElement>('[role="slider"]')?.focus({ preventScroll: true })
  fromPointer(e)
}
function onMove(e: PointerEvent) {
  if (dragging.value) fromPointer(e)
}
function onUp() {
  if (!dragging.value) return
  dragging.value = false
  emit('change', value.value)
}

function onKeydown(e: KeyboardEvent) {
  if (props.disabled) return
  const rtl = track.value ? getComputedStyle(track.value).direction === 'rtl' : false
  const big = Math.max(props.step, range.value / 10)
  const map: Record<string, number> = {
    ArrowUp: props.step,
    ArrowDown: -props.step,
    ArrowRight: rtl ? -props.step : props.step,
    ArrowLeft: rtl ? props.step : -props.step,
    PageUp: big,
    PageDown: -big,
  }
  let next: number | null = null
  if (e.key in map) next = value.value + (map[e.key] ?? 0)
  else if (e.key === 'Home') next = props.min
  else if (e.key === 'End') next = props.max
  if (next === null) return
  e.preventDefault()
  pointerType.value = 'keyboard'
  set(next)
  emit('change', value.value)
}
</script>

<template>
  <div
    :class="['wk-slider', { 'wk-slider--disabled': disabled, 'wk-slider--active': dragging, 'wk-slider--focused': focused }, $attrs.class]"
    :style="($attrs.style as any)"
  >
    <span v-if="label" :id="`wk-slider-label-${uid}`" class="wk-slider__label">{{ label }}</span>
    <div
      ref="track"
      class="wk-slider__hit"
      :style="{ '--_p': `${percent}%` }"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onUp"
      @lostpointercapture="onUp"
    >
      <span class="wk-slider__track" aria-hidden="true">
        <span class="wk-slider__fill" />
        <span v-for="i in Math.max(0, tickCount - 1)" :key="i" class="wk-slider__tick" :style="{ insetInlineStart: `${(i / tickCount) * 100}%` }" />
      </span>
      <span
        class="wk-slider__thumb"
        role="slider"
        :tabindex="disabled ? -1 : 0"
        :aria-valuemin="min"
        :aria-valuemax="max"
        :aria-valuenow="value"
        :aria-valuetext="format ? display : undefined"
        :aria-labelledby="label ? `wk-slider-label-${uid}` : undefined"
        :aria-disabled="disabled ? 'true' : undefined"
        :aria-orientation="'horizontal'"
        @keydown="onKeydown"
        @focus="focused = true"
        @blur="focused = false"
        v-bind="{ ...$attrs, class: undefined, style: undefined }"
      >
        <span v-if="bubble" class="wk-slider__bubble" aria-hidden="true">{{ display }}</span>
      </span>
    </div>
    <input v-if="name" type="hidden" :name="name" :value="value" />
  </div>
</template>
