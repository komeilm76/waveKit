<script setup lang="ts">
/**
 * WRangeSlider — two-thumb range slider (M3 range slider; WAI-ARIA multi-thumb slider pattern).
 *
 * - `v-model` is a `[start, end]` tuple; the thumbs never cross (`minDistance` keeps them apart).
 * - Pointer: pressing the track grabs the closer thumb and drags it (pointer capture); pressing
 *   between two collapsed thumbs picks the direction you pressed toward, and grabbing collapsed
 *   thumbs picks the one you then drag toward. Grabbing a thumb off-centre never moves it.
 * - Touch waits for the touch slop: horizontal starts a drag, vertical is a page scroll (no value
 *   change), a tap jumps on release. If the browser takes over (pointercancel), the range reverts.
 * - Each thumb is its own `role="slider"` tab stop with a name ("Minimum"/"Maximum", see `labels`)
 *   and dynamic `aria-valuemin`/`aria-valuemax` (the other thumb is its limit), inside a
 *   `role="group"` labelled by `label`.
 * - Keyboard per thumb: arrows ±step, PageUp/PageDown ±10 %, Home/End to the thumb's limits. RTL aware.
 * - `change` fires on commit and only when the range actually changed, like a native range input.
 * - Forms: with `name`, two hidden inputs share the name (`FormData.getAll(name)` → [start, end]).
 */
import { closestThumb, dragSlop, getDirection, moveRangeThumb, normalizeRange, sliderKeyTarget, thumbBounds, trackRatio, type RangeValue } from '@wavekit/core'
import { computed, ref, useId } from 'vue'
import { focusLeaves } from '../../utils/focus.ts'
import { joinIds } from '../../utils/ids.ts'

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
    /** M3 Expressive track size, same scale as WSlider (track 16 / 24 / 40 / 56 / 96 px). */
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
    /** Error state; a string is also shown as the message under the slider (e.g. from `useForm`). */
    error?: string | boolean
  }>(),
  { min: 0, max: 100, step: 1, minDistance: 0, bubble: true, label: undefined, format: undefined, name: undefined, labels: () => ({}), error: undefined, size: 'xs' },
)
const model = defineModel<RangeValue>({ default: () => [0, 100] })
/** `blur` fires once focus leaves both thumbs (moving between them is not a blur). */
const emit = defineEmits<{ change: [value: RangeValue]; blur: [e: FocusEvent] }>()
const root = ref<HTMLElement | null>(null)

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

function valueAtX(clientX: number): number {
  const el = track.value!
  return props.min + trackRatio(clientX, el.getBoundingClientRect(), isRtl()) * span.value
}

/** The pointer that owns the drag (other fingers are ignored). */
let dragId: number | null = null
/** Offset of the press from the grabbed thumb's centre (0 for track presses). */
let grab = 0
/** A press whose thumb or intent is not decided yet: touch (drag or page scroll?) or collapsed thumbs (which one?). */
let pending: { x: number; y: number; id: number; hit: -1 | 0 | 1; collapsed: boolean } | null = null

const centreOf = (thumb: 0 | 1) => {
  const r = thumbEls[thumb]?.getBoundingClientRect()
  return r ? r.left + r.width / 2 : 0
}
/** Both thumbs as close as they may get: a grab cannot tell which one the user means yet. */
const isCollapsed = () => value.value[1] - value.value[0] <= Math.max(props.minDistance, 0) + Number.EPSILON

function begin(e: PointerEvent, thumb: 0 | 1, downX: number, onThumb: boolean) {
  active.value = thumb
  raised.value = thumb
  dragId = e.pointerId
  dragStart = [...value.value]
  latest = null
  grab = onThumb ? downX - centreOf(thumb) : 0
  track.value?.setPointerCapture?.(e.pointerId)
  thumbEls[thumb]?.focus({ preventScroll: true })
}
/** Thumb for a press at `downX`; for collapsed thumbs, the one the movement `dx` heads toward. */
function pickThumb(p: NonNullable<typeof pending>, dx: number): 0 | 1 {
  if (p.collapsed && p.hit >= 0 && dx !== 0) return (dx < 0) !== (getDirection(track.value) === 'rtl') ? 0 : 1
  return p.hit === -1 ? closestThumb(valueAtX(p.x), value.value) : p.hit
}

function onDown(e: PointerEvent) {
  if (props.disabled || e.button > 0 || !track.value || active.value !== null || pending) return
  pointerType = e.pointerType
  // Pressing a thumb itself always grabs that thumb (even when the other one is closer).
  const found = thumbEls.findIndex((t) => t !== null && t.contains(e.target as Node))
  const hit = (found === 0 || found === 1 ? found : -1) as -1 | 0 | 1
  const p = { x: e.clientX, y: e.clientY, id: e.pointerId, hit, collapsed: hit >= 0 && isCollapsed() }
  if (e.pointerType === 'touch' || p.collapsed) {
    pending = p
    if (p.collapsed && e.pointerType !== 'touch') track.value.setPointerCapture?.(e.pointerId)
    return
  }
  const thumb = pickThumb(p, 0)
  begin(e, thumb, e.clientX, hit >= 0)
  if (hit < 0) move(thumb, valueAtX(e.clientX))
}
function onMove(e: PointerEvent) {
  if (pending && e.pointerId === pending.id) {
    const dx = e.clientX - pending.x
    const dy = e.clientY - pending.y
    if (Math.hypot(dx, dy) < dragSlop(e.pointerType)) return
    const p = pending
    pending = null
    if (e.pointerType === 'touch' && Math.abs(dx) <= Math.abs(dy)) return // a page scroll
    begin(e, pickThumb(p, dx), p.x, p.hit >= 0)
  }
  if (active.value !== null && e.pointerId === dragId) move(active.value, valueAtX(e.clientX - grab))
}
function onUp(e: PointerEvent) {
  if (pending && e.pointerId === pending.id) {
    // A tap: a tap on a thumb only focuses it; a tap on the track moves the closer thumb there.
    const p = pending
    pending = null
    const thumb = pickThumb(p, 0)
    raised.value = thumb
    thumbEls[thumb]?.focus({ preventScroll: true })
    if (p.hit >= 0) return
    latest = null
    const written = move(thumb, valueAtX(p.x))
    latest = null
    if (written) emit('change', [...written])
    return
  }
  if (active.value === null || e.pointerId !== dragId) return
  active.value = null
  dragId = null
  const start = dragStart
  const end = latest
  dragStart = latest = null
  if (start && end && !same(start, end)) emit('change', [...end])
}
/** The browser took the gesture over (scroll, pinch-zoom): revert, never commit. */
function onCancel(e: PointerEvent) {
  if (pending?.id === e.pointerId) pending = null
  if (active.value === null || e.pointerId !== dragId) return
  active.value = null
  dragId = null
  const start = dragStart
  dragStart = latest = null
  if (start && !same(start, value.value)) model.value = start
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
    ref="root"
    :class="['wk-slider', 'wk-slider--range', { [`wk-slider--${size}`]: size !== 'xs', 'wk-slider--disabled': disabled, 'wk-slider--focused': focused !== null, 'wk-slider--error': !!error }, $attrs.class]"
    :style="($attrs.style as any)"
  >
    <span v-if="label" :id="labelId" class="wk-slider__label">{{ label }}</span>
    <div
      ref="track"
      role="group"
      class="wk-slider__hit"
      :aria-labelledby="label ? labelId : undefined"
      :style="{ '--_p0': `${percents[0]}%`, '--_p1': `${percents[1]}%` }"
      v-bind="{ ...$attrs, class: undefined, style: undefined, 'aria-describedby': undefined }"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onCancel"
      @lostpointercapture.self="onUp"
      @focusout="(e: FocusEvent) => focusLeaves(e, root) && emit('blur', e)"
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
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="joinIds($attrs['aria-describedby'], typeof error === 'string' && error ? `${labelId}-error` : undefined)"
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
    <p v-if="typeof error === 'string' && error" :id="`${labelId}-error`" class="wk-support-text wk-support-text--error">{{ error }}</p>
  </div>
</template>
