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
 * - Variants (same as WSlider): `size` xs–xl, `orientation="vertical"` (the range grows upward; a
 *   vertical touch drag adjusts it, a horizontal one scrolls the page; arrows never mirror on the
 *   vertical axis) and `marks` (stop dots, optionally labelled; pressing a label jumps the closer thumb there).
 * - `glass` (or the site-wide setting): Liquid Glass, as WSlider. A translucent track and two white
 *   knobs centred on their values; the one being dragged swells into a clear lens, so the fill (and
 *   the other knob, when close) refracts through it. The track keeps half a knob of room at each end.
 */
import { clamp, closestThumb, dragSlop, getDirection, moveRangeThumb, normalizeRange, sliderKeyTarget, thumbBounds, trackRatio, type RangeValue } from '@wavekit/core'
import { computed, ref, useId } from 'vue'
import { useGlass } from '../../composables/useGlass.ts'
import type { GlassPreference } from '../../context.ts'
import { focusFromPointer, focusLeaves, useExposedFocus } from '../../utils/focus.ts'
import { joinIds } from '../../utils/ids.ts'
import WGlass from '../WGlass/WGlass.vue'
import { sliderLens } from '../WSlider/glass.ts'
import { normalizeMarks, type SliderMark } from '../WSlider/marks.ts'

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
    orientation?: 'horizontal' | 'vertical'
    /** Stop dots on the track, optionally labelled: `[0, 50, 100]` or `[{ value: 0, label: 'Free' }, …]`. */
    marks?: SliderMark[]
    /** Liquid Glass knobs (`true`, `'dark'` for white text); `false` opts out of the site-wide setting. */
    glass?: GlassPreference
  }>(),
  { min: 0, max: 100, step: 1, minDistance: 0, bubble: true, label: undefined, format: undefined, name: undefined, labels: () => ({}), error: undefined, size: 'xs', orientation: 'horizontal', marks: undefined, glass: undefined },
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
/**
 * The thumb being driven from the keyboard. Focus that came from a pointer is not :focus-visible,
 * and stays so when arrow keys follow, so this shows the ring and the value bubble instead.
 */
const keyed = ref<0 | 1 | null>(null)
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
const vertical = computed(() => props.orientation === 'vertical')
const glassTint = useGlass(() => props.glass)
/** The lens in each knob, the same glass as WSlider's at this size. */
const lens = computed(() => sliderLens(props.size))
// The vertical axis is never mirrored in RTL.
const isRtl = () => (!vertical.value && track.value ? getComputedStyle(track.value).direction === 'rtl' : false)
/** The pointer coordinate along the slider axis. */
const along = (e: { clientX: number; clientY: number }) => (vertical.value ? e.clientY : e.clientX)
/** The same for a remembered press `{ x, y }`. */
const along2 = (p: { x: number; y: number }) => (vertical.value ? p.y : p.x)
const markList = computed(() => normalizeMarks(props.marks, props.min, props.max))
const hasLabels = computed(() => markList.value.some((m) => m.label))
const markText = (v: number) => markList.value.find((m) => m.value === v && m.label)?.label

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

/** Value under a pointer coordinate along the axis (vertical: the bottom is `min`). */
function valueAt(coord: number): number {
  const r = track.value!.getBoundingClientRect()
  const ratio = vertical.value ? (r.height > 0 ? clamp((r.bottom - coord) / r.height, 0, 1) : 0) : trackRatio(coord, r, isRtl())
  return props.min + ratio * span.value
}

/** The pointer that owns the drag (other fingers are ignored). */
let dragId: number | null = null
/** Offset of the press from the grabbed thumb's centre (0 for track presses). */
let grab = 0
/** A press whose thumb or intent is not decided yet: touch (drag or page scroll?) or collapsed thumbs (which one?). */
let pending: { x: number; y: number; id: number; hit: -1 | 0 | 1; collapsed: boolean } | null = null

const centreOf = (thumb: 0 | 1) => {
  const r = thumbEls[thumb]?.getBoundingClientRect()
  return r ? (vertical.value ? r.top + r.height / 2 : r.left + r.width / 2) : 0
}
/** Both thumbs as close as they may get: a grab cannot tell which one the user means yet. */
const isCollapsed = () => value.value[1] - value.value[0] <= Math.max(props.minDistance, 0) + Number.EPSILON

function begin(e: PointerEvent, thumb: 0 | 1, downAt: number, onThumb: boolean) {
  active.value = thumb
  raised.value = thumb
  dragId = e.pointerId
  dragStart = [...value.value]
  latest = null
  grab = onThumb ? downAt - centreOf(thumb) : 0
  track.value?.setPointerCapture?.(e.pointerId)
  focusFromPointer(thumbEls[thumb])
}
/** Thumb for a press; for collapsed thumbs, the one the movement (dx, dy) heads toward. */
function pickThumb(p: NonNullable<typeof pending>, dx: number, dy = 0): 0 | 1 {
  // Movement toward `min`: leftward (rightward in RTL), or downward when vertical.
  const towardMin = vertical.value ? dy > 0 : (dx < 0) !== (getDirection(track.value) === 'rtl')
  if (p.collapsed && p.hit >= 0 && (vertical.value ? dy : dx) !== 0) return towardMin ? 0 : 1
  return p.hit === -1 ? closestThumb(valueAt(along2(p)), value.value) : p.hit
}

function onDown(e: PointerEvent) {
  if (props.disabled || e.button > 0 || !track.value || active.value !== null || pending) return
  // No compatibility mousedown: its default would move focus off the thumb (to the body, for a
  // press on the track) right after it was focused, and start a text selection.
  e.preventDefault()
  keyed.value = null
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
  begin(e, thumb, along(e), hit >= 0)
  if (hit < 0) move(thumb, valueAt(along(e)))
}
function onMove(e: PointerEvent) {
  if (pending && e.pointerId === pending.id) {
    const dx = e.clientX - pending.x
    const dy = e.clientY - pending.y
    if (Math.hypot(dx, dy) < dragSlop(e.pointerType)) return
    const p = pending
    pending = null
    // Touch movement across the slider axis is a page scroll; the browser takes it.
    if (e.pointerType === 'touch' && (vertical.value ? Math.abs(dy) <= Math.abs(dx) : Math.abs(dx) <= Math.abs(dy))) return
    begin(e, pickThumb(p, dx, dy), along2(p), p.hit >= 0)
  }
  if (active.value !== null && e.pointerId === dragId) move(active.value, valueAt(along(e) - grab))
}
function onUp(e: PointerEvent) {
  if (pending && e.pointerId === pending.id) {
    // A tap: a tap on a thumb only focuses it; a tap on the track moves the closer thumb there.
    const p = pending
    pending = null
    const thumb = pickThumb(p, 0)
    raised.value = thumb
    focusFromPointer(thumbEls[thumb])
    if (p.hit >= 0) return
    latest = null
    const written = move(thumb, valueAt(along2(p)))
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

/** Pressing a mark label moves the closer thumb to exactly that mark (ties: the one it can reach). */
function onMarkPress(e: PointerEvent, v: number) {
  e.stopPropagation()
  if (props.disabled || e.button > 0 || active.value !== null || pending) return
  e.preventDefault()
  keyed.value = null
  pointerType = e.pointerType
  const [lo, hi] = value.value
  // Closer by distance; outside the range this is always the near end. Ties: the lower thumb.
  const thumb: 0 | 1 = v - lo <= hi - v ? 0 : 1
  raised.value = thumb
  latest = null
  const written = move(thumb, v)
  latest = null
  focusFromPointer(thumbEls[thumb])
  if (written) emit('change', [...written])
}

function onKeydown(thumb: 0 | 1, e: KeyboardEvent) {
  if (props.disabled) return
  // Full-range step sizes (PageUp = 10 % of the slider); moveRangeThumb applies the thumb's limits,
  // so Home/End land on the other thumb (minus minDistance) when it is in the way.
  const target = sliderKeyTarget(e.key, value.value[thumb], bounds.value, isRtl())
  if (target === null) return
  e.preventDefault()
  keyed.value = thumb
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
    'aria-valuetext': props.format ? display(value.value[thumb]) : markText(value.value[thumb]),
    'aria-label': names.value[thumb],
  }
}
defineExpose({ focus: useExposedFocus() })
</script>

<template>
  <div
    ref="root"
    :class="[
      'wk-slider',
      'wk-slider--range',
      {
        [`wk-slider--${size}`]: size !== 'xs',
        'wk-slider--disabled': disabled,
        'wk-slider--focused': focused !== null,
        'wk-slider--error': !!error,
        'wk-slider--vertical': vertical,
        'wk-slider--marks': hasLabels,
        'wk-slider--glass': glassTint,
        'wk-slider--glass-dark': glassTint === 'dark',
      },
      $attrs.class,
    ]"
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
        <span
          v-for="i in Math.max(0, tickCount - 1)"
          :key="i"
          class="wk-slider__tick"
          :style="vertical ? { insetBlockEnd: `${(i / tickCount) * 100}%` } : { insetInlineStart: `${(i / tickCount) * 100}%` }"
        />
        <span
          v-for="m in markList"
          :key="`m${m.value}`"
          :class="['wk-slider__stop', { 'wk-slider__stop--active': m.percent >= percents[0] && m.percent <= percents[1] }]"
          :style="{ '--_m': `${m.percent}%` }"
        />
      </span>
      <span
        v-for="thumb in ([0, 1] as const)"
        :key="thumb"
        :ref="(el) => (thumbEls[thumb] = el as HTMLElement | null)"
        :class="['wk-slider__thumb', { 'wk-slider__thumb--active': active === thumb, 'wk-slider__thumb--raised': raised === thumb, 'wk-slider__thumb--keyboard': keyed === thumb }]"
        :style="{ '--_p': `${percents[thumb]}%` }"
        role="slider"
        :tabindex="disabled ? -1 : 0"
        v-bind="thumbAria(thumb)"
        :aria-disabled="disabled ? 'true' : undefined"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="joinIds($attrs['aria-describedby'], typeof error === 'string' && error ? `${labelId}-error` : undefined)"
        :aria-orientation="orientation"
        @keydown="onKeydown(thumb, $event)"
        @focus="focused = thumb"
        @blur="focused = keyed = null"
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
        <span v-if="bubble" class="wk-slider__bubble" aria-hidden="true">{{ display(value[thumb]) }}</span>
      </span>
      <span v-if="hasLabels" class="wk-slider__marks" aria-hidden="true">
        <span v-for="m in markList.filter((x) => x.label)" :key="m.value" class="wk-slider__mark" :style="{ '--_m': `${m.percent}%` }" @pointerdown="onMarkPress($event, m.value)">{{ m.label }}</span>
      </span>
    </div>
    <template v-if="name">
      <input type="hidden" :name="name" :value="value[0]" />
      <input type="hidden" :name="name" :value="value[1]" />
    </template>
    <p v-if="typeof error === 'string' && error" :id="`${labelId}-error`" class="wk-support-text wk-support-text--error">{{ error }}</p>
  </div>
</template>
