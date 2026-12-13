<script setup lang="ts">
/**
 * WScrollField — M3 Expressive scroll field: pick a number by scrolling a wheel *or* typing it.
 *
 *  - Scroll: drag/flick vertically (follows the finger, projects the fling, settles on a value),
 *    the mouse wheel steps one value per notch, tapping a neighbour row selects it.
 *  - Type: focus and type digits; Enter or blur commits (clamped, or wrapped when `loop`), Escape
 *    reverts. Typing never fights the wheel: the wheel hides while you type.
 *  - Finite (rubber band at the ends) or `loop` (wraps around, e.g. minutes).
 *  - Sizes follow the digits it holds: `sm` 1–2, `md` 3, `lg` 4 (default: from `max`).
 *  - Compose several for compound values (hours : minutes, feet + inches) — see the stories.
 *
 * Accessibility: the input is a native-feeling `spinbutton` (aria-valuenow/min/max/valuetext incl. the
 * suffix), labelled by `label`. ArrowUp/Down step, PageUp/PageDown step by `pageStep`, Home/End jump
 * to the ends. The wheel rows are presentational (`aria-hidden`). Reduced motion settles instantly.
 *
 * `glass` (or the site-wide setting; liquid-glass.md §19): the wheel is a pane of glass and the
 * selected band a tinted glass lens that magnifies the rows passing under it. A light follows the
 * pointer and a drag blooms it; the pane never scales (that re-renders its refraction every frame),
 * the lens swells and lifts while the wheel moves, stretching along the motion with its speed, and
 * settles with the value. Every mode settles on a spring that carries a flick's speed and lands with
 * a slight give, as a detent.
 */
import { createDragSession, rubberBand } from '@wavekit/core'
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import { joinIds } from '../../utils/ids.ts'
import { useGlassTouch, useGlassWobble } from '../../utils/glassTouch.ts'
import { useGlass } from '../../composables/useGlass.ts'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'
import type { GlassPreference } from '../../context.ts'
import WGlass from '../WGlass/WGlass.vue'

// Attributes (aria-*, data-*, id, listeners) go to the spinbutton input; class/style to the wrapper.
defineOptions({ name: 'WScrollField', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    min?: number
    max?: number
    step?: number
    /** Step for PageUp / PageDown (in values). Default: 10 steps. */
    pageStep?: number
    /** Wrap around at the ends. */
    loop?: boolean
    size?: 'sm' | 'md' | 'lg'
    label: string
    hideLabel?: boolean
    /** Unit shown after the field and read with the value (e.g. "cm", "min"). */
    suffix?: string
    /** Zero-pad to this many digits (e.g. 2 for minutes: 05). */
    pad?: number
    /** Custom display/readout text. Typing still uses plain numbers. */
    format?: (value: number) => string
    disabled?: boolean
    readonly?: boolean
    /** Form field name: submits the numeric value (not the padded / formatted display text). */
    name?: string
    /** Error state; a string is also shown as the message under the field (e.g. from `useForm`). */
    error?: string | boolean
    /** Liquid Glass (`true` adaptive, `'dark'` white text over photos); `false` opts out of the site-wide setting. */
    glass?: GlassPreference
  }>(),
  {
    min: 0,
    max: 99,
    step: 1,
    pageStep: undefined,
    loop: false,
    size: undefined,
    hideLabel: false,
    suffix: undefined,
    pad: undefined,
    format: undefined,
    disabled: false,
    readonly: false,
    name: undefined,
    error: undefined,
    glass: undefined,
  },
)
const glassTint = useGlass(() => props.glass)
const glassTouch = useGlassTouch({ swell: 0, enabled: () => glassTint.value !== null && !props.disabled && !props.readonly })
// Unbound = `min`. The cast keeps `update:modelValue` typed as `number` (it never emits undefined).
const model = defineModel<number>({ default: undefined as unknown as number })
const emit = defineEmits<{ change: [value: number] }>()

const id = `wk-scroll-field-${useId()}`
const reduced = useReducedMotion()
const decimals = computed(() => (String(props.step).split('.')[1] ?? '').length)
const count = computed(() => Math.max(1, Math.floor((props.max - props.min) / props.step + 1e-9) + 1))
const digits = computed(() => Math.max(String(Math.trunc(Math.abs(props.max))).length, String(Math.trunc(Math.abs(props.min))).length))
const resolvedSize = computed(() => props.size ?? (digits.value <= 2 ? 'sm' : digits.value === 3 ? 'md' : 'lg'))
const rowHeight = computed(() => ({ sm: 48, md: 56, lg: 64 })[resolvedSize.value])

const wrap = (i: number) => ((i % count.value) + count.value) % count.value
const clampIdx = (i: number) => Math.min(count.value - 1, Math.max(0, i))
const normIdx = (i: number) => (props.loop ? wrap(i) : clampIdx(i))
const valueAt = (i: number) => Number((props.min + normIdx(i) * props.step).toFixed(decimals.value))
const indexOf = (v: number | undefined) => (v === undefined || Number.isNaN(v) ? 0 : normIdx(Math.round((v - props.min) / props.step)))
function text(v: number): string {
  if (props.format) return props.format(v)
  const s = v.toFixed(decimals.value)
  return props.pad ? s.padStart(props.pad + (v < 0 ? 1 : 0), '0') : s
}

/** Continuous wheel position in value indices (unwrapped while looping). */
const pos = ref(indexOf(model.value))
const current = computed(() => valueAt(Math.round(pos.value)))
watch(model, (v) => {
  if (dragging.value || animating) return
  if (v === undefined || valueAt(Math.round(pos.value)) === v) return
  pos.value = indexOf(v)
})
watch([() => props.min, () => props.max, () => props.step], () => (pos.value = indexOf(model.value)))

function commit(i: number) {
  const v = valueAt(i)
  if (v !== model.value) {
    model.value = v
    emit('change', v)
  }
}

/* ── settle animation ── */
let raf = 0
let animating = false
let animTarget = 0
/** Settling after a drag/step: the rows (not the input) show the moving values. */
const settling = ref(false)
function stopAnim() {
  if (raf && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(raf)
  raf = 0
  animating = false
  settling.value = false
}
/** The settle's velocity (values per second): a retarget mid-settle (repeated keys, a wheel notch)
 *  and a fling's hand-off keep their momentum instead of restarting from rest. */
let vel = 0
/* A spring a little under critical damping: the wheel lands on its value with a slight give (about
   1 % of a row), as a detent; a flick's speed carries into it. */
const SPRING_K = 210
const SPRING_C = 2 * 0.82 * Math.sqrt(SPRING_K)
function settleTo(target: number, v0 = animating ? vel : 0) {
  stopAnim()
  const from = pos.value
  if (reduced.value || typeof requestAnimationFrame === 'undefined' || Math.abs(target - from) < 0.001) {
    pos.value = target
    vel = 0
    finish(target)
    return
  }
  animating = true
  settling.value = true
  animTarget = target
  // At most the speed that reaches the target as a critically damped spring would: no wild overshoot.
  const cap = Math.abs(target - from) * Math.sqrt(SPRING_K) * 1.2
  vel = Math.sign(v0) === Math.sign(target - from) ? Math.max(-cap, Math.min(cap, v0)) : 0
  let last: number | null = null
  const tick = (now: number) => {
    // Integrate in ≤ 4 ms steps (stable for any frame rate, and after a dropped frame).
    let dt = Math.min(0.064, last === null ? 1 / 60 : (now - last) / 1000)
    last = now
    let x = pos.value
    while (dt > 0) {
      const h = Math.min(dt, 0.004)
      vel += (-SPRING_K * (x - target) - SPRING_C * vel) * h
      x += vel * h
      dt -= h
    }
    pos.value = x
    if (Math.abs(x - target) > 0.002 || Math.abs(vel) > 0.02) raf = requestAnimationFrame(tick)
    else {
      raf = 0
      animating = false
      settling.value = false
      vel = 0
      finish(target)
    }
  }
  raf = requestAnimationFrame(tick)
}
function finish(target: number) {
  // Keep the unwrapped position small while looping.
  pos.value = props.loop ? wrap(target) : target
  commit(target)
}
onBeforeUnmount(stopAnim)

function stepBy(n: number) {
  if (props.disabled || props.readonly) return
  // Repeated presses during a settle accumulate from where it is heading.
  const base = animating ? animTarget : Math.round(pos.value)
  let target = base + n
  if (!props.loop) target = clampIdx(target)
  settleTo(target)
}

/* ── rows (virtualised: only the visible neighbours are rendered) ── */
const rows = computed(() => {
  const centre = Math.round(pos.value)
  const out: { key: number; label: string; y: number; dist: number; centre: boolean }[] = []
  for (let k = -3; k <= 3; k++) {
    const i = centre + k
    if (!props.loop && (i < 0 || i >= count.value)) continue
    const off = i - pos.value
    out.push({ key: i, label: text(valueAt(i)), y: off * rowHeight.value, dist: Math.abs(off), centre: k === 0 })
  }
  return out
})
/** The rows inside the selection band (its own clipped copy, in the band's colours). */
const bandRows = computed(() => rows.value.filter((r) => r.dist < 1.25))

/* ── typing ── */
const typing = ref(false)
// One wobble as an error appears, unless the value is being typed (an error it mounts with: none).
const wobble = useGlassWobble(() => Boolean(props.error), () => glassTint.value !== null && !props.disabled && !typing.value && !reduced.value)
const draft = ref('')
const input = ref<HTMLInputElement | null>(null)
const shown = computed(() => (typing.value ? draft.value : text(current.value)))
function onInput(e: Event) {
  const el = e.target as HTMLInputElement
  const allowed = el.value.replace(props.min < 0 ? /[^\d.-]/g : /[^\d.]/g, '')
  if (allowed !== el.value) el.value = allowed
  typing.value = true
  draft.value = allowed
}
function commitDraft() {
  if (!typing.value) return
  typing.value = false
  const n = Number(draft.value)
  if (draft.value.trim() === '' || Number.isNaN(n)) return
  let i = Math.round((n - props.min) / props.step)
  i = props.loop ? wrap(i) : clampIdx(i)
  stopAnim()
  pos.value = i
  commit(i)
}
function cancelDraft() {
  typing.value = false
  draft.value = ''
}

function onKeydown(e: KeyboardEvent) {
  // An IME's Enter / Escape / arrows belong to the composition, not to the field.
  if (props.disabled || e.isComposing) return
  const page = Math.max(1, Math.round((props.pageStep ?? props.step * 10) / props.step))
  switch (e.key) {
    case 'ArrowUp':
      commitDraft()
      stepBy(1)
      break
    case 'ArrowDown':
      commitDraft()
      stepBy(-1)
      break
    case 'PageUp':
      commitDraft()
      stepBy(page)
      break
    case 'PageDown':
      commitDraft()
      stepBy(-page)
      break
    case 'Home':
      if (props.readonly) return
      cancelDraft()
      settleTo(0)
      break
    case 'End':
      if (props.readonly) return
      cancelDraft()
      settleTo(count.value - 1)
      break
    case 'Enter':
      if (!typing.value) return
      commitDraft()
      break
    case 'Escape':
      if (!typing.value) return
      cancelDraft()
      break
    default:
      return
  }
  e.preventDefault()
}
function onFocus() {
  input.value?.select()
}

/* ── wheel: one value per notch; at a finite end the page scrolls instead ── */
let wheelAcc = 0
function onWheel(e: WheelEvent) {
  if (props.disabled || props.readonly || typing.value) return
  const dir = e.deltaY < 0 ? 1 : -1 // wheel up → larger values (they sit above)
  const at = Math.round(pos.value)
  if (!props.loop && ((dir > 0 && at >= count.value - 1) || (dir < 0 && at <= 0))) return
  e.preventDefault()
  wheelAcc += e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY
  if (Math.abs(wheelAcc) < 40 && e.deltaMode === 0 && Math.abs(e.deltaY) < 40) return
  wheelAcc = 0
  stepBy(dir)
}

/* ── drag / flick ── */
const dragging = ref(false)
const drag = createDragSession({ axis: 'y' })
let dragFrom = 0
function onPointerDown(e: PointerEvent) {
  if (props.disabled || props.readonly || e.button > 0 || typing.value) return
  // A mouse press on the unfocused input must not start a text selection; the tap focuses it instead.
  if (e.pointerType === 'mouse' && e.target === input.value && document.activeElement !== input.value) e.preventDefault()
  drag.start(e)
  stopAnim()
  dragFrom = pos.value
}
function onPointerMove(e: PointerEvent) {
  const m = drag.move(e)
  if (m?.phase !== 'dragging') return
  if (m.started) {
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    dragging.value = true
  }
  // Dragging down reveals the values above (larger), like a physical wheel.
  let p = dragFrom + m.delta / rowHeight.value
  if (!props.loop) {
    const max = count.value - 1
    if (p < 0) p = -rubberBand(-p * rowHeight.value) / rowHeight.value
    else if (p > max) p = max + rubberBand((p - max) * rowHeight.value) / rowHeight.value
  }
  pos.value = p
}
function onPointerUp(e: PointerEvent) {
  const release = drag.end(e)
  if (!release) return
  if (!dragging.value) return onTap(e)
  dragging.value = false
  // Project the fling (≈ 250 ms of travel), then settle on a whole value.
  let target = Math.round(pos.value + (release.velocity * 250) / rowHeight.value)
  if (!props.loop) target = clampIdx(target)
  // The finger's speed (px/ms → values/s) carries into the settle.
  settleTo(target, (release.velocity * 1000) / rowHeight.value)
}
function onPointerCancel(e: PointerEvent) {
  drag.cancel(e)
  // Also follows every pointerup (lostpointercapture), when nothing is dragging any more.
  if (!dragging.value) return
  dragging.value = false
  settleTo(props.loop ? Math.round(pos.value) : clampIdx(Math.round(pos.value)))
}
/* ── speed: the glass lens stretches along the motion ──
   While the wheel moves, a frame loop measures how fast the values pass (smoothed, 0…1 at about 14
   values a second) and writes it to the wheel as --_v, straight to the style (not through Vue: no
   re-render per frame). It falls back to 0 as the wheel slows, and stops with it. */
const wheelEl = ref<HTMLElement | null>(null)
let speedRaf = 0
watch(
  () => (dragging.value || settling.value) && glassTint.value !== null && !reduced.value,
  (on) => {
    if (!on || typeof requestAnimationFrame === 'undefined') return
    if (speedRaf) return
    let prev = pos.value
    let prevT: number | null = null
    let speed = 0
    const tick = (now: number) => {
      const el = wheelEl.value
      const moving = dragging.value || settling.value
      const dt = prevT === null ? 1 / 60 : Math.max(0.001, (now - prevT) / 1000)
      prevT = now
      const raw = moving ? Math.min(1, Math.abs(pos.value - prev) / dt / 14) : 0
      prev = pos.value
      speed += (raw - speed) * 0.3
      if (!moving && speed < 0.01) speed = 0
      el?.style.setProperty('--_v', speed.toFixed(3))
      speedRaf = moving || speed > 0 ? requestAnimationFrame(tick) : 0
    }
    speedRaf = requestAnimationFrame(tick)
  },
)
onBeforeUnmount(() => {
  if (speedRaf && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(speedRaf)
})

/** A tap on a neighbour row selects it; a tap on the centre focuses the input for typing. */
function onTap(e: PointerEvent) {
  const wheel = e.currentTarget as HTMLElement
  const r = wheel.getBoundingClientRect()
  if (!r.height) return input.value?.focus()
  const rowsAway = Math.round((r.top + r.height / 2 - e.clientY) / rowHeight.value)
  if (rowsAway !== 0) stepBy(rowsAway)
  else input.value?.focus()
}

const ariaText = computed(() => (props.suffix ? `${text(current.value)} ${props.suffix}` : text(current.value)))
defineExpose({ stepBy, focus: () => input.value?.focus() })
</script>

<template>
  <div
    :class="[
      'wk-scroll-field',
      `wk-scroll-field--${resolvedSize}`,
      {
        'wk-scroll-field--disabled': disabled,
        'wk-scroll-field--typing': typing,
        'wk-scroll-field--moving': dragging || settling,
        'wk-scroll-field--error': !!error,
        'wk-scroll-field--glass': !!glassTint,
        'wk-scroll-field--glass-dark': glassTint === 'dark',
        'wk-scroll-field--wobble': wobble,
      },
      $attrs.class,
    ]"
    :style="[{ '--_row': `${rowHeight}px`, '--_digits': String(Math.max(digits, pad ?? 0)) }, $attrs.style as any]"
  >
    <span :id="`${id}-label`" :class="['wk-scroll-field__label', { 'wk-visually-hidden': hideLabel }]">{{ label }}</span>
    <div class="wk-scroll-field__body">
      <div
        ref="wheelEl"
        class="wk-scroll-field__wheel"
        v-on="glassTouch"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerCancel"
        @lostpointercapture.self="onPointerCancel"
        @wheel="onWheel"
      >
        <WGlass
          v-if="glassTint"
          as="span"
          class="wk-glass-layer wk-glass-layer--thin"
          radius="auto"
          :bezel="12"
          :thickness="18"
          :blur="2"
          :specular="0.55"
          :tint="glassTint"
        />
        <div class="wk-scroll-field__rows" aria-hidden="true">
          <span
            v-for="r in rows"
            :key="r.key"
            :class="['wk-scroll-field__row', { 'wk-scroll-field__row--centre': r.centre }]"
            :style="{ '--_y': `${-r.y}px`, '--_o': (r.y / rowHeight).toFixed(3), opacity: Math.max(0, 1 - r.dist * 0.45) }"
            >{{ r.label }}</span
          >
        </div>
        <!-- The selection band's own copy of the rows: a value takes the band's colour exactly as it
             crosses the band's edge (the rows outside are masked there). Glass magnifies it: a lens. -->
        <div class="wk-scroll-field__band" aria-hidden="true">
          <div class="wk-scroll-field__band-rows">
            <span v-for="r in bandRows" :key="r.key" class="wk-scroll-field__band-row" :style="{ '--_y': `${-r.y}px` }">{{ r.label }}</span>
          </div>
        </div>
        <input
          :id="id"
          ref="input"
          v-bind="{ ...$attrs, class: undefined, style: undefined }"
          class="wk-scroll-field__input"
          type="text"
          role="spinbutton"
          inputmode="decimal"
          autocomplete="off"
          enterkeyhint="done"
          :value="shown"
          :aria-labelledby="`${id}-label`"
          :aria-valuenow="current"
          :aria-valuemin="min"
          :aria-valuemax="max"
          :aria-valuetext="ariaText"
          :aria-invalid="error ? 'true' : undefined"
          :aria-describedby="joinIds($attrs['aria-describedby'], typeof error === 'string' && error ? `${id}-error` : undefined)"
          :disabled="disabled"
          :readonly="readonly"
          @input="onInput"
          @keydown="onKeydown"
          @focus="onFocus"
          @blur="commitDraft"
        />
      </div>
      <span v-if="suffix" class="wk-scroll-field__suffix" aria-hidden="true">{{ suffix }}</span>
    </div>
    <input v-if="name" type="hidden" :name="name" :value="current" :disabled="disabled" />
    <p v-if="typeof error === 'string' && error" :id="`${id}-error`" class="wk-support-text wk-support-text--error">{{ error }}</p>
  </div>
</template>
