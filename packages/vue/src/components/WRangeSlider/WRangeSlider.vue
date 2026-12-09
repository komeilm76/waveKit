<script setup lang="ts">
/**
 * WRangeSlider — two-thumb range slider (M3 range slider; WAI-ARIA multi-thumb slider pattern).
 *
 * - `v-model` is a `[start, end]` tuple; the thumbs never cross (`minDistance` keeps them apart).
 * - Pointer: pressing the track grabs the closer thumb and drags it (pointer capture); pressing
 *   between two collapsed thumbs picks the direction you pressed toward. Touch keeps `pan-y` so the
 *   page still scrolls vertically.
 * - Each thumb is its own `role="slider"` tab stop with a name ("Minimum"/"Maximum", see `labels`)
 *   and dynamic `aria-valuemin`/`aria-valuemax` (the other thumb is its limit), inside a
 *   `role="group"` labelled by `label`.
 * - Keyboard per thumb: arrows ±step, PageUp/PageDown ±10 %, Home/End to the thumb's limits. RTL aware.
 * - `change` fires on commit and only when the range actually changed, like a native range input.
 * - Forms: with `name`, two hidden inputs share the name (`FormData.getAll(name)` → [start, end]).
 */
import { closestThumb, moveRangeThumb, normalizeRange, sliderKeyTarget, thumbBounds, trackRatio, type RangeValue } from '@wavekit/core'
import { computed, ref, useId } from 'vue'

// class/style go on the root; other attributes (data-*, listeners) on the group element.
defineOptions({ name: 'WRangeSlider', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    min?: number
    max?: number
    step?: number
    /** Smallest allowed distance between the two thumbs. */
    minDistance?: number
    label?: string
    disabled?: boolean
    /** Show the value bubble while interacting. */
    bubble?: boolean
    /** Show tick marks for each step (only when there are ≤ 20 steps). */
    ticks?: boolean
    format?: (value: number) => string
    name?: string
    /** Accessible names of the two thumbs. */
    labels?: { start?: string; end?: string }
  }>(),
  { min: 0, max: 100, step: 1, minDistance: 0, bubble: true, label: undefined, format: undefined, name: undefined, labels: () => ({}) },
)
const model = defineModel<RangeValue>({ default: () => [0, 100] })
const emit = defineEmits<{ change: [value: RangeValue] }>()

const uid = useId()
const labelId = `wk-range-slider-label-${uid}`
const track = ref<HTMLElement | null>(null)
/** Thumb elements by index (function refs: array refs inside v-for have no guaranteed order). */
const thumbEls: Array<HTMLElement | null> = [null, null]
/** Thumb being dragged (null when idle). */
const active = ref<0 | 1 | null>(null)
/** Last-used thumb — raised above the other so a collapsed range stays grabbable. */
const raised = ref<0 | 1>(1)
const focused = ref<0 | 1 | null>(null)
let pointerType = ''
let dragStart: RangeValue | null = null
/** Last range written. The model ref only catches up once a v-model parent has re-rendered, so
 * `change` reports what was written instead of re-reading the (stale) prop. */
let latest: RangeValue | null = null

const bounds = computed(() => ({ min: props.min, max: props.max, step: props.step }))
const span = computed(() => Math.max(props.max - props.min, Number.EPSILON))
const value = computed<RangeValue>(() => normalizeRange(model.value, bounds.value))
const percents = computed(() => value.value.map((v) => ((v - props.min) / span.value) * 100) as [number, number])
const display = (v: number) => (props.format ? props.format(v) : String(v))
const names = computed(() => [props.labels.start ?? 'Minimum', props.labels.end ?? 'Maximum'] as const)
const tickCount = computed(() => {
  const n = Math.round(span.value / props.step)
  return props.ticks && n <= 20 ? n : 0
})
const isRtl = () => (track.value ? getComputedStyle(track.value).direction === 'rtl' : false)

const same = (a: RangeValue, b: RangeValue) => a[0] === b[0] && a[1] === b[1]

/** Moves `thumb` to `target` (snapped, never crossing the other thumb); returns the written
 * range, or null when nothing changed. */
function move(thumb: 0 | 1, target: number): RangeValue | null {
  const current = latest ?? value.value
  const next = moveRangeThumb(current, thumb, target, bounds.value, props.minDistance)
  if (same(next, current)) return null
  model.value = next
  latest = next
  if (pointerType === 'touch') navigator.vibrate?.(4)
  return next
}

function valueAt(e: PointerEvent): number {
  const el = track.value!
  return props.min + trackRatio(e.clientX, el.getBoundingClientRect(), isRtl()) * span.value
}

function onDown(e: PointerEvent) {
  if (props.disabled || e.button > 0 || !track.value) return
  pointerType = e.pointerType
  const target = valueAt(e)
  // Pressing a thumb itself always grabs that thumb (even when the other one is closer).
  const hit = thumbEls.findIndex((t) => t !== null && t.contains(e.target as Node))
  const thumb: 0 | 1 = hit === 0 || hit === 1 ? hit : closestThumb(target, value.value)
  active.value = thumb
  raised.value = thumb
  dragStart = [...value.value]
  latest = null
  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  thumbEls[thumb]?.focus({ preventScroll: true })
  if (hit < 0) move(thumb, target)
}
function onMove(e: PointerEvent) {
  if (active.value !== null) move(active.value, valueAt(e))
}
function onUp() {
  if (active.value === null) return
  active.value = null
  const start = dragStart
  const end = latest
  dragStart = latest = null
  if (start && end && !same(start, end)) emit('change', [...end])
}

function onKeydown(thumb: 0 | 1, e: KeyboardEvent) {
  if (props.disabled) return
  // Full-range step sizes (PageUp = 10 % of the slider); moveRangeThumb applies the thumb's limits,
  // so Home/End land on the other thumb (minus minDistance) when it is in the way.
  const target = sliderKeyTarget(e.key, value.value[thumb], bounds.value, isRtl())
  if (target === null) return
  e.preventDefault()
  pointerType = 'keyboard'
  raised.value = thumb
  latest = null
  const written = move(thumb, target)
  latest = null
  if (written) emit('change', [...written])
}

const thumbAria = (thumb: 0 | 1) => {
  const [lo, hi] = thumbBounds(value.value, thumb, bounds.value, props.minDistance)
  return {
    'aria-valuemin': lo,
    'aria-valuemax': hi,
    'aria-valuenow': value.value[thumb],
    'aria-valuetext': props.format ? display(value.value[thumb]) : undefined,
    'aria-label': names.value[thumb],
  }
}
</script>

<template>
  <div
    :class="['wk-slider', 'wk-slider--range', { 'wk-slider--disabled': disabled, 'wk-slider--focused': focused !== null }, $attrs.class]"
    :style="($attrs.style as any)"
  >
    <span v-if="label" :id="labelId" class="wk-slider__label">{{ label }}</span>
    <div
      ref="track"
      role="group"
      class="wk-slider__hit"
      :aria-labelledby="label ? labelId : undefined"
      :style="{ '--_p0': `${percents[0]}%`, '--_p1': `${percents[1]}%` }"
      v-bind="{ ...$attrs, class: undefined, style: undefined }"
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
        v-for="thumb in ([0, 1] as const)"
        :key="thumb"
        :ref="(el) => (thumbEls[thumb] = el as HTMLElement | null)"
        :class="['wk-slider__thumb', { 'wk-slider__thumb--active': active === thumb, 'wk-slider__thumb--raised': raised === thumb }]"
        :style="{ '--_p': `${percents[thumb]}%` }"
        role="slider"
        :tabindex="disabled ? -1 : 0"
        v-bind="thumbAria(thumb)"
        :aria-disabled="disabled ? 'true' : undefined"
        aria-orientation="horizontal"
        @keydown="onKeydown(thumb, $event)"
        @focus="focused = thumb"
        @blur="focused = null"
      >
        <span v-if="bubble" class="wk-slider__bubble" aria-hidden="true">{{ display(value[thumb]) }}</span>
      </span>
    </div>
    <template v-if="name">
      <input type="hidden" :name="name" :value="value[0]" />
      <input type="hidden" :name="name" :value="value[1]" />
    </template>
  </div>
</template>
