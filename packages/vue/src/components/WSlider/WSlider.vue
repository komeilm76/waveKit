<script setup lang="ts">
/**
 * WSlider — single-value slider (WAI-ARIA slider pattern).
 *
 * - Pointer: press anywhere on the track to jump, then drag (pointer capture keeps tracking
 *   outside the element). Grabbing the thumb off-centre never moves the value (grab offset).
 * - Touch waits for the touch slop: a horizontal move starts the drag, a vertical one is a page
 *   scroll and leaves the value alone, a tap jumps on release. `touch-action: pan-y pinch-zoom`.
 *   If the browser takes the gesture over (pointercancel), the value reverts and `change` does not fire.
 * - The thumb squashes into a pill while dragging (shape morph on a spatial spring) and a
 *   value bubble pops up above the finger, where it is not hidden by the thumb.
 * - Keyboard: arrows ±step, PageUp/PageDown ±10 %, Home/End min/max. RTL aware.
 * - M3 Expressive variants: `size` xs–xl (track 16 / 24 / 40 / 56 / 96 px), `centered` (the fill
 *   grows from the middle of the range, for values around a neutral point like balance or
 *   exposure) and `orientation="vertical"` (value grows upward; a vertical touch drag adjusts it and a
 *   horizontal one scrolls the page; arrows are never flipped in RTL on the vertical axis).
 * - `marks`: stop dots on the track (filled where the track is active) with optional labels under it
 *   (beside it when vertical). Pressing a label jumps there. A labelled mark is also the
 *   `aria-valuetext` when the value sits on it (unless `format` is given).
 * - `icon` (md / lg / xl): an inset icon at the start of the active track (M3 Expressive). When the
 *   active part gets too short for it, it moves past the handle onto the inactive track.
 * - Haptic tick on step changes for touch (where supported).
 * - `change` fires on commit (release / key press) and only when the value actually changed,
 *   like a native range input; `update:modelValue` tracks every step while dragging.
 * - `glass` (or the site-wide setting): Liquid Glass. The handle is a white knob that swells into a
 *   clear lens while dragged, so the fill refracts through it (the lens is laid out at its swollen
 *   size and scaled down at rest, so the glass is drawn 1:1); the track is translucent. The knob
 *   is centred on the value, so the track leaves room for half a knob at each end. On the thick md /
 *   lg / xl tracks it is an upright handle (at most 48 px along the track), so it never hides the fill.
 */
import { clamp, dragSlop, grabOffset, sliderKeyTarget, snapToStep, trackRatio } from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useGlass } from '../../composables/useGlass.ts'
import type { GlassPreference } from '../../context.ts'
import { focusFromPointer, useExposedFocus } from '../../utils/focus.ts'
import { joinIds } from '../../utils/ids.ts'
import WGlass from '../WGlass/WGlass.vue'
import { normalizeMarks, type SliderMark } from './marks.ts'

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
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
    /** Fill from the middle of the range instead of from `min`. */
    centered?: boolean
    orientation?: 'horizontal' | 'vertical'
    /** Error state; a string is also shown as the message under the slider (e.g. from `useForm`). */
    error?: string | boolean
    /** Stop dots on the track, optionally labelled: `[0, 50, 100]` or `[{ value: 0, label: 'Off' }, …]`. */
    marks?: SliderMark[]
    /** Inset icon (SVG markup, trusted strings only) at the start of the active track; md / lg / xl sizes only. */
    icon?: string
    /** Liquid Glass knob (`true`, `'dark'` for white text); `false` opts out of the site-wide setting. */
    glass?: GlassPreference
  }>(),
  { min: 0, max: 100, step: 1, bubble: true, label: undefined, format: undefined, name: undefined, size: 'xs', centered: false, orientation: 'horizontal', error: undefined, marks: undefined, icon: undefined, glass: undefined },
)
const model = defineModel<number>({ default: 0 })
const emit = defineEmits<{ change: [value: number] }>()

const uid = useId()
const track = ref<HTMLElement | null>(null)
const dragging = ref(false)
const focused = ref(false)
/**
 * The thumb is being driven from the keyboard. Focus that came from a pointer is not :focus-visible,
 * and stays so when arrow keys follow, so this shows the ring and the value bubble instead.
 */
const keyed = ref(false)
const pointerType = ref('')
/** Value when the current drag started — `change` only fires when the release differs. */
let dragStart: number | null = null
/** Last value written during the drag. The model ref only catches up once a v-model parent has
 * re-rendered, so `change` must report what was written, not re-read the (stale) prop. */
let dragLatest: number | null = null

const range = computed(() => Math.max(props.max - props.min, Number.EPSILON))
const value = computed(() => clamp(model.value, props.min, props.max))
const percent = computed(() => ((value.value - props.min) / range.value) * 100)
const display = computed(() => (props.format ? props.format(value.value) : String(value.value)))
const markList = computed(() => normalizeMarks(props.marks, props.min, props.max))
const hasLabels = computed(() => markList.value.some((m) => m.label))
/** Spoken value: `format` wins, then the label of a mark the value sits on. */
const valueText = computed(() => (props.format ? display.value : markList.value.find((m) => m.value === value.value && m.label)?.label))
/** Is the track active (filled) at this percentage? */
const activeAt = (p: number) => (props.centered ? (p >= Math.min(50, percent.value) && p <= Math.max(50, percent.value)) : p <= percent.value)
const tickCount = computed(() => {
  const n = Math.round(range.value / props.step)
  return props.ticks && n <= 20 ? n : 0
})

const vertical = computed(() => props.orientation === 'vertical')
const glassTint = useGlass(() => props.glass)
/**
 * The knob's shorter side per size, as in slider.css: min(track + 8 px across, 1.5 tracks + 12 px
 * capped at 48 px along). The lens's bezel and depth scale with it (a bezel past half the short side
 * would bend the whole lens).
 */
const KNOB = { xs: 24, sm: 32, md: 48, lg: 48, xl: 48 } as const
const lens = computed(() => ({ bezel: Math.round(KNOB[props.size] * 0.67), thickness: Math.round(KNOB[props.size] * 0.58) }))

/* Inset icon: only on tracks thick enough to hold it, and not for centred sliders (no single start). */
const showIcon = computed(() => !!props.icon && !props.centered && (props.size === 'md' || props.size === 'lg' || props.size === 'xl'))
const trackEl = ref<HTMLElement | null>(null)
const trackLength = ref(0)
let trackObserver: ResizeObserver | undefined
const measureTrack = () => {
  const el = trackEl.value
  if (el) trackLength.value = vertical.value ? el.offsetHeight : el.offsetWidth
}
onMounted(() => {
  measureTrack()
  if (trackEl.value && typeof ResizeObserver !== 'undefined') {
    trackObserver = new ResizeObserver(measureTrack)
    trackObserver.observe(trackEl.value)
  }
})
watch(() => [props.orientation, props.size], () => nextTick(measureTrack))
onBeforeUnmount(() => trackObserver?.disconnect())
/** The icon (plus its inset and the gap to the handle) no longer fits in the active part: move it past the handle. */
const iconOutside = computed(() => {
  const iconSize = props.size === 'xl' ? 32 : 24
  return (percent.value / 100) * trackLength.value < iconSize + 10 + 12
})
/** Centred fill: from the middle of the range to the value (either side). */
const fillStyle = computed(() => {
  if (!props.centered) return {}
  const p = percent.value
  return { '--_f0': `${Math.min(50, p)}%`, '--_fs': `${Math.abs(p - 50)}%` }
})

const bounds = () => ({ min: props.min, max: props.max, step: props.step })
// The vertical axis is never mirrored in RTL.
const isRtl = () => (!vertical.value && track.value ? getComputedStyle(track.value).direction === 'rtl' : false)
/** The pointer coordinate along the slider axis. */
const along = (e: { clientX: number; clientY: number }) => (vertical.value ? e.clientY : e.clientX)

/** Writes the snapped value and returns it, or null when nothing changed. */
function set(v: number): number | null {
  const next = snapToStep(v, bounds())
  if (next === value.value) return null
  model.value = next
  dragLatest = next
  if (pointerType.value === 'touch') navigator.vibrate?.(4)
  return next
}

/** The pointer that owns the drag (other fingers are ignored). */
let dragId: number | null = null
/** A touch press that has not yet shown whether it is a slider drag or a page scroll. */
let pending: { x: number; y: number; id: number; onThumb: boolean } | null = null
/** Offset of the press from the thumb centre when the thumb itself was grabbed. */
let grab = 0

const thumbEl = () => track.value?.querySelector<HTMLElement>('[role="slider"]') ?? null
/** Presses on the thumb's own hit area (44 px wide) keep their offset; track presses jump. */
function grabAt(x: number, onThumb: boolean) {
  const r = thumbEl()?.getBoundingClientRect()
  grab = onThumb && r ? grabOffset(x, vertical.value ? r.top + r.height / 2 : r.left + r.width / 2, Infinity) : 0
}
const isOnThumb = (e: PointerEvent) => Boolean(thumbEl()?.contains(e.target as Node))
function fromPointer(e: PointerEvent) {
  const el = track.value
  if (!el) return
  const r = el.getBoundingClientRect()
  // Vertical: the bottom is `min` (ratio measured upward).
  const ratio = vertical.value ? (r.height > 0 ? clamp((r.bottom - (e.clientY - grab)) / r.height, 0, 1) : 0) : trackRatio(e.clientX - grab, r, isRtl())
  set(props.min + ratio * range.value)
}
/** Start dragging; `downX` is where the press began (for the grab offset). */
function begin(e: PointerEvent, downX: number, onThumb: boolean) {
  dragging.value = true
  dragId = e.pointerId
  dragStart = value.value
  dragLatest = value.value
  grabAt(downX, onThumb)
  track.value?.setPointerCapture?.(e.pointerId)
  focusFromPointer(thumbEl())
}

function onDown(e: PointerEvent) {
  if (props.disabled || e.button > 0 || dragging.value || pending) return
  // No compatibility mousedown: its default would move focus off the thumb (to the body, for a
  // press on the track) right after it was focused, and start a text selection.
  e.preventDefault()
  keyed.value = false
  pointerType.value = e.pointerType
  if (e.pointerType === 'touch') {
    pending = { x: e.clientX, y: e.clientY, id: e.pointerId, onThumb: isOnThumb(e) }
    return
  }
  begin(e, along(e), isOnThumb(e))
  fromPointer(e)
}
function onMove(e: PointerEvent) {
  if (pending && e.pointerId === pending.id) {
    const dx = e.clientX - pending.x
    const dy = e.clientY - pending.y
    if (Math.hypot(dx, dy) < dragSlop('touch')) return
    const down = pending
    pending = null
    // Movement across the slider axis is a page scroll; the browser takes it.
    if (vertical.value ? Math.abs(dy) <= Math.abs(dx) : Math.abs(dx) <= Math.abs(dy)) return
    begin(e, vertical.value ? down.y : down.x, down.onThumb)
    fromPointer(e)
    return
  }
  if (dragging.value && e.pointerId === dragId) fromPointer(e)
}
function onUp(e: PointerEvent) {
  if (pending && e.pointerId === pending.id) {
    // A tap: jump to it (a tap on the thumb itself keeps the value).
    const down = pending
    pending = null
    dragStart = dragLatest = value.value
    grabAt(vertical.value ? down.y : down.x, down.onThumb)
    focusFromPointer(thumbEl())
    fromPointer(e)
    const start = dragStart
    const end = dragLatest
    dragStart = dragLatest = null
    if (end !== start) emit('change', end)
    return
  }
  if (!dragging.value || e.pointerId !== dragId) return
  dragging.value = false
  dragId = null
  const start = dragStart
  const end = dragLatest
  dragStart = dragLatest = null
  if (end !== null && end !== start) emit('change', end)
}
/** The browser took the gesture over (scroll, pinch-zoom): revert, never commit. */
function onCancel(e: PointerEvent) {
  if (pending?.id === e.pointerId) pending = null
  if (!dragging.value || e.pointerId !== dragId) return
  dragging.value = false
  dragId = null
  const start = dragStart
  dragStart = dragLatest = null
  if (start !== null && start !== value.value) model.value = start
}

/** Pressing a mark label jumps to exactly that mark (labels sit outside the track's hit area). */
function onMarkPress(e: PointerEvent, v: number) {
  e.stopPropagation()
  if (props.disabled || e.button > 0 || dragging.value) return
  e.preventDefault() // keep focus where it goes next: the thumb
  keyed.value = false
  pointerType.value = e.pointerType
  const written = set(v)
  dragLatest = null
  focusFromPointer(thumbEl())
  if (written !== null) emit('change', written)
}

function onKeydown(e: KeyboardEvent) {
  if (props.disabled) return
  const next = sliderKeyTarget(e.key, value.value, bounds(), isRtl())
  if (next === null) return
  e.preventDefault()
  keyed.value = true
  pointerType.value = 'keyboard'
  const written = set(next)
  if (written !== null) emit('change', written)
}
defineExpose({ focus: useExposedFocus() })
</script>

<template>
  <div
    :class="[
      'wk-slider',
      {
        [`wk-slider--${size}`]: size !== 'xs',
        'wk-slider--disabled': disabled,
        'wk-slider--active': dragging,
        'wk-slider--focused': focused,
        'wk-slider--centered': centered,
        'wk-slider--vertical': vertical,
        'wk-slider--error': !!error,
        'wk-slider--marks': hasLabels,
        'wk-slider--glass': glassTint,
        'wk-slider--glass-dark': glassTint === 'dark',
      },
      $attrs.class,
    ]"
    :style="($attrs.style as any)"
  >
    <span v-if="label" :id="`wk-slider-label-${uid}`" class="wk-slider__label">{{ label }}</span>
    <div
      ref="track"
      class="wk-slider__hit"
      :style="{ '--_p': `${percent}%`, ...fillStyle }"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onCancel"
      @lostpointercapture.self="onUp"
    >
      <span ref="trackEl" class="wk-slider__track" aria-hidden="true">
        <span class="wk-slider__fill" />
        <span
          v-for="m in markList"
          :key="`m${m.value}`"
          :class="['wk-slider__stop', { 'wk-slider__stop--active': activeAt(m.percent) }]"
          :style="{ '--_m': `${m.percent}%` }"
        />
        <span v-if="showIcon" :class="['wk-slider__icon', { 'wk-slider__icon--outside': iconOutside }]" v-html="icon" />
        <span
          v-for="i in Math.max(0, tickCount - 1)"
          :key="i"
          class="wk-slider__tick"
          :style="vertical ? { insetBlockEnd: `${(i / tickCount) * 100}%` } : { insetInlineStart: `${(i / tickCount) * 100}%` }"
        />
      </span>
      <span
        :class="['wk-slider__thumb', { 'wk-slider__thumb--keyboard': keyed }]"
        role="slider"
        :tabindex="disabled ? -1 : 0"
        :aria-valuemin="min"
        :aria-valuemax="max"
        :aria-valuenow="value"
        :aria-valuetext="valueText"
        :aria-labelledby="label ? `wk-slider-label-${uid}` : undefined"
        :aria-disabled="disabled ? 'true' : undefined"
        :aria-orientation="orientation"
        @keydown="onKeydown"
        @focus="focused = true"
        @blur="focused = keyed = false"
        v-bind="{ ...$attrs, class: undefined, style: undefined }"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="joinIds($attrs['aria-describedby'], typeof error === 'string' && error ? `wk-slider-error-${uid}` : undefined)"
      >
        <WGlass
          v-if="glassTint"
          as="span"
          class="wk-slider__lens"
          edge="magnify"
          surface="convex-circle"
          radius="auto"
          :bezel="lens.bezel"
          :thickness="lens.thickness"
          :min-scale="0.5"
          :blur="0"
          :specular="0.7"
          :dispersion="0.3"
          tint="none"
        />
        <span v-if="bubble" class="wk-slider__bubble" aria-hidden="true">{{ display }}</span>
      </span>
      <span v-if="hasLabels" class="wk-slider__marks" aria-hidden="true">
        <span v-for="m in markList.filter((x) => x.label)" :key="m.value" class="wk-slider__mark" :style="{ '--_m': `${m.percent}%` }" @pointerdown="onMarkPress($event, m.value)">{{ m.label }}</span>
      </span>
    </div>
    <input v-if="name" type="hidden" :name="name" :value="value" />
    <p v-if="typeof error === 'string' && error" :id="`wk-slider-error-${uid}`" class="wk-support-text wk-support-text--error">{{ error }}</p>
  </div>
</template>
