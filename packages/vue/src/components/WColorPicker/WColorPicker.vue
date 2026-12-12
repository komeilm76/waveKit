<script setup lang="ts">
/**
 * WColorPicker — choose a colour: a saturation × brightness square, a hue slider, an optional alpha
 * slider, a hex field, an eyedropper and swatches (Vuetify's `v-color-picker`, React Aria's
 * ColorArea / ColorSlider, the WAI-ARIA slider pattern).
 *
 *  - **Model:** a CSS colour string in `format` (`hex` → `#6750a4`, `rgb` → `rgb(103 80 164)`,
 *    `hsl` → `hsl(256 34% 48%)`; with `alpha`, translucent colours carry it: `#6750a480`,
 *    `rgb(… / 0.5)`), or `null`. Any CSS colour is accepted in (named colours and `oklch()` are
 *    resolved by the browser). `update:modelValue` follows every drag step; `change` fires once at
 *    the end of a drag, a key press, a swatch, the eyedropper or a typed hex.
 *  - **The square** sets saturation (along the inline axis: it grows to the left in RTL) and
 *    brightness (upward). Its thumb is one `role="slider"` with `aria-roledescription="2D slider"`
 *    and both values in `aria-valuetext`. Keys: ←/→ saturation and ↑/↓ brightness by 1 % (Shift
 *    10 %), Page Up / Down brightness by 10 %, Home / End saturation to 0 / 100 %. Horizontal keys
 *    follow the screen in RTL.
 *  - **Sliders:** hue (0–360°) and alpha (0–100 %): arrows by 1 (Shift 10), Page Up / Down by 10,
 *    Home / End to the ends. A touch press waits to see whether it is a page scroll; the square
 *    takes the press at once (it is two-dimensional).
 *  - Greys keep their hue and black keeps hue and saturation, so the hue slider never jumps.
 *  - **Hex field:** WMaskInput (`#` + up to 6, or 8 with `alpha`, hex digits). Six (or eight)
 *    digits apply as you type; shorthand `#f80` applies on Enter or blur; anything else shows an
 *    error and keeps the colour.
 *  - **Eyedropper** (`eyeDropper`, on by default): a button where the browser has the EyeDropper API
 *    (Chromium); elsewhere it is not shown.
 *  - **Swatches:** a `listbox` of options with one tab stop (arrows, Home / End, Enter / Space).
 *  - **States:** `disabled` (nothing focusable, 38 %), `readonly` (focusable and announced, nothing
 *    changes), `loading` (a progress line and `aria-busy`; still usable), focused and pressed thumbs
 *    (ring; the thumb grows while dragged).
 *  - `hideArea`, `hideSliders`, `hideInputs` for a smaller picker (e.g. swatches only). The
 *    `actions` slot sits at the end (OK / Cancel in a popover). Not glass: like a calendar, it is
 *    dense content.
 */
import { clamp, dragSlop, formatColor, getDirection, hsvFromColor, hsvToRgb, parseColor, relativeLuminance, sameColor, trackRatio, type ColorFormat, type Hsva, type Rgba } from '@wavekit/core'
import { computed, onMounted, ref, watch } from 'vue'
import { useRovingFocus } from '../../composables/useRovingFocus.ts'
import { focusFromPointer, focusInto, focusLeaves } from '../../utils/focus.ts'
import WMaskInput from '../WMaskInput/WMaskInput.vue'
import WProgress from '../WProgress/WProgress.vue'

defineOptions({ name: 'WColorPicker' })

export type ColorSwatch = string | { value: string; label?: string }

const model = defineModel<string | null>({ default: null })
const props = withDefaults(
  defineProps<{
    /** The model's notation. */
    format?: ColorFormat
    /** An alpha slider; translucent colours keep their alpha in the model. */
    alpha?: boolean
    /** Preset colours, as CSS colours or `{ value, label }` (the label names it for screen readers). */
    swatches?: ColorSwatch[]
    /** An eyedropper button, where the browser supports it. */
    eyeDropper?: boolean
    hideArea?: boolean
    hideSliders?: boolean
    hideInputs?: boolean
    /** Accessible name of the whole picker (a `group`). */
    label?: string
    disabled?: boolean
    /** Focusable and announced, but nothing changes. */
    readonly?: boolean
    /** Busy (saving, loading a palette): a progress line and `aria-busy`. The picker stays usable. */
    loading?: boolean
    /** Form field name: a hidden input submits the model. */
    name?: string
    labels?: {
      area?: string
      saturation?: string
      brightness?: string
      hue?: string
      alpha?: string
      hex?: string
      invalidHex?: string
      eyeDropper?: string
      swatches?: string
      loading?: string
    }
  }>(),
  { format: 'hex', swatches: () => [], eyeDropper: true, label: 'Colour picker', name: undefined, labels: () => ({}) },
)
const emit = defineEmits<{
  /** The end of a drag, a key press, a swatch, the eyedropper or a typed hex. */
  change: [value: string | null]
  /** Focus entered the picker (moving inside it doesn't count). */
  focus: [e: FocusEvent]
  /** Focus left the picker. */
  blur: [e: FocusEvent]
}>()
defineSlots<{ actions?: () => unknown }>()

const t = computed(() => ({
  area: props.labels.area ?? 'Saturation and brightness',
  saturation: props.labels.saturation ?? 'Saturation',
  brightness: props.labels.brightness ?? 'Brightness',
  hue: props.labels.hue ?? 'Hue',
  alpha: props.labels.alpha ?? 'Alpha',
  hex: props.labels.hex ?? 'Hex',
  invalidHex: props.labels.invalidHex ?? 'Enter a hex colour like #6750A4',
  eyeDropper: props.labels.eyeDropper ?? 'Pick a colour from the screen',
  swatches: props.labels.swatches ?? 'Swatches',
  loading: props.labels.loading ?? 'Loading',
}))

const root = ref<HTMLElement | null>(null)
const areaEl = ref<HTMLElement | null>(null)
const hueEl = ref<HTMLElement | null>(null)
const alphaEl = ref<HTMLElement | null>(null)
const swatchList = ref<HTMLElement | null>(null)

const interactive = computed(() => !props.disabled && !props.readonly)
const rtl = () => getDirection(root.value) === 'rtl'

/* ── Value ─────────────────────────────────────────────────────────────── */

/** Any CSS colour: the core parser, else the browser (named colours, `oklch()`, `color-mix()`). */
function resolve(value: string | null | undefined): Rgba | null {
  const parsed = parseColor(value)
  if (parsed || !value || typeof document === 'undefined' || !CSS.supports('color', value)) return parsed
  const probe = document.createElement('span')
  probe.style.color = value
  probe.style.display = 'none'
  document.body.append(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  return parseColor(computed)
}

const hsv = ref<Hsva>({ h: 0, s: 0, v: 1, a: 1 })
const rgba = computed(() => hsvToRgb(hsv.value))
const output = (c: Rgba) => formatColor(c, props.format, props.alpha)

watch(
  [model, () => props.alpha],
  () => {
    const next = resolve(model.value)
    if (!next) return
    if (!props.alpha) next.a = 1
    // A value this picker emitted comes back: keep the thumbs where they are.
    if (sameColor(next, rgba.value)) return
    hsv.value = hsvFromColor(next, hsv.value)
  },
  { immediate: true },
)

/** The value the picker shows now. (`model.value` still reads the old prop right after a write, until the parent re-renders.) */
let current: string | null = null
watch(model, (v) => (current = v), { immediate: true })
function set(next: Hsva, commit: boolean) {
  hsv.value = next
  const value = output(hsvToRgb(next))
  if (value !== current) model.value = current = value
  if (commit) emit('change', value)
}

/* ── Pointer ───────────────────────────────────────────────────────────── */

type Part = 'area' | 'hue' | 'alpha'
const elOf = (part: Part) => (part === 'area' ? areaEl : part === 'hue' ? hueEl : alphaEl).value
const thumbOf = (part: Part) => elOf(part)?.querySelector<HTMLElement>('[role="slider"]') ?? null
const dragging = ref<Part | null>(null)
let drag: { part: Part; id: number; start: string | null } | null = null
/** A touch press on a slider that has not yet shown whether it is a drag or a page scroll. */
let pending: { part: Part; id: number; x: number; y: number } | null = null

function fromPointer(part: Part, e: PointerEvent) {
  const el = elOf(part)
  if (!el) return
  const r = el.getBoundingClientRect()
  const x = trackRatio(e.clientX, r, rtl())
  if (part === 'area') {
    const y = r.height > 0 ? clamp((e.clientY - r.top) / r.height, 0, 1) : 0
    set({ ...hsv.value, s: x, v: 1 - y }, false)
  } else if (part === 'hue') set({ ...hsv.value, h: x * 360 }, false)
  else set({ ...hsv.value, a: x }, false)
}
function begin(part: Part, e: PointerEvent): boolean {
  // Captured first: it throws for a pointer that is no longer down, and a drag recorded before
  // that would never end — every later press would be ignored.
  try {
    elOf(part)?.setPointerCapture?.(e.pointerId)
  } catch {
    return false
  }
  drag = { part, id: e.pointerId, start: current }
  dragging.value = part
  focusFromPointer(thumbOf(part))
  return true
}
/** A press without a drag (a touch tap, or no capture to drag with): jump there and commit. */
function tap(part: Part, e: PointerEvent) {
  const start = current
  focusFromPointer(thumbOf(part))
  fromPointer(part, e)
  if (current !== start) emit('change', current)
}
/** The drag is over: commit it (a release) or put the value back (the browser took the gesture). */
function end(commit: boolean) {
  if (!drag) return
  const { start } = drag
  drag = null
  dragging.value = null
  if (current === start) return
  if (commit) emit('change', current)
  else {
    model.value = current = start
    const back = resolve(start)
    if (back) hsv.value = hsvFromColor(back, hsv.value)
  }
}
function onDown(part: Part, e: PointerEvent) {
  if (!interactive.value || e.button > 0) return
  if (drag || pending) {
    // A second finger while one drags: ignored. A new primary pointer means the last release never
    // arrived (it went to another window, the capture was lost): finish that one and go on.
    if (!e.isPrimary) return
    end(true)
    pending = null
  }
  // No compatibility mousedown: it would move the focus off the thumb and start a text selection.
  e.preventDefault()
  if (e.pointerType === 'touch' && part !== 'area') {
    pending = { part, id: e.pointerId, x: e.clientX, y: e.clientY }
    return
  }
  if (begin(part, e)) fromPointer(part, e)
  else tap(part, e)
}
function onMove(part: Part, e: PointerEvent) {
  if (pending && pending.part === part && e.pointerId === pending.id) {
    const dx = e.clientX - pending.x
    const dy = e.clientY - pending.y
    if (Math.hypot(dx, dy) < dragSlop('touch')) return
    pending = null
    // Movement across the slider is a page scroll; the browser takes it.
    if (Math.abs(dx) <= Math.abs(dy)) return
    if (begin(part, e)) fromPointer(part, e)
    return
  }
  if (drag?.part === part && e.pointerId === drag.id) fromPointer(part, e)
}
function onUp(part: Part, e: PointerEvent) {
  if (pending && pending.part === part && e.pointerId === pending.id) {
    // A tap: jump to it.
    pending = null
    tap(part, e)
    return
  }
  if (drag?.part === part && e.pointerId === drag.id) end(true)
}
/** The capture went away without a release (the element was hidden, another capture took it). */
function onLostCapture(part: Part, e: PointerEvent) {
  if (drag?.part === part && e.pointerId === drag.id) end(true)
}
/** The browser took the gesture over (scroll, pinch-zoom): revert, never commit. */
function onCancel(part: Part, e: PointerEvent) {
  if (pending?.id === e.pointerId) pending = null
  if (drag?.part === part && e.pointerId === drag.id) end(false)
}

/* ── Keyboard ──────────────────────────────────────────────────────────── */

/** Keyboard focus (as opposed to a press) on a thumb: the ring shows (also after a key on a pointer-focused thumb). */
const keyed = ref<Part | null>(null)
function onKey(part: Part, e: KeyboardEvent) {
  if (e.altKey || e.ctrlKey || e.metaKey) return
  const step = e.shiftKey ? 0.1 : 0.01
  const flip = rtl() ? -1 : 1
  const h = hsv.value
  let next: Hsva | null = null
  if (part === 'area') {
    const s = (d: number) => ({ ...h, s: clamp(h.s + d, 0, 1) })
    const v = (d: number) => ({ ...h, v: clamp(h.v + d, 0, 1) })
    next =
      e.key === 'ArrowRight' ? s(step * flip)
      : e.key === 'ArrowLeft' ? s(-step * flip)
      : e.key === 'ArrowUp' ? v(step)
      : e.key === 'ArrowDown' ? v(-step)
      : e.key === 'PageUp' ? v(0.1)
      : e.key === 'PageDown' ? v(-0.1)
      : e.key === 'Home' ? { ...h, s: 0 }
      : e.key === 'End' ? { ...h, s: 1 }
      : null
  } else {
    const key = part === 'hue' ? 'h' : 'a'
    const max = part === 'hue' ? 360 : 1
    const unit = part === 'hue' ? (e.shiftKey ? 10 : 1) : step
    const big = part === 'hue' ? 10 : 0.1
    const by = (d: number) => ({ ...h, [key]: clamp(h[key] + d, 0, max) })
    next =
      e.key === 'ArrowRight' ? by(unit * flip)
      : e.key === 'ArrowLeft' ? by(-unit * flip)
      : e.key === 'ArrowUp' ? by(unit)
      : e.key === 'ArrowDown' ? by(-unit)
      : e.key === 'PageUp' ? by(big)
      : e.key === 'PageDown' ? by(-big)
      : e.key === 'Home' ? { ...h, [key]: 0 }
      : e.key === 'End' ? { ...h, [key]: max }
      : null
  }
  if (!next) return
  e.preventDefault()
  keyed.value = part
  if (!interactive.value) return
  // Round to the step grid so repeated keys land on whole percentages / degrees.
  next = { h: Math.round(next.h * 10) / 10, s: Math.round(next.s * 1000) / 1000, v: Math.round(next.v * 1000) / 1000, a: Math.round(next.a * 1000) / 1000 }
  set(next, true)
}

/* ── Hex field ─────────────────────────────────────────────────────────── */

const hexTokens = { H: { pattern: /[0-9a-f]/i, transform: (c: string) => c.toUpperCase() } }
const hexMask = computed(() => (props.alpha ? ['\\#HHHHHH', '\\#HHHHHHHH'] : '\\#HHHHHH'))
const hexText = ref('')
const hexError = ref<string | null>(null)
watch(
  [rgba, model, () => props.alpha],
  () => {
    hexText.value = model.value == null ? '' : formatColor(rgba.value, 'hex', props.alpha).toUpperCase()
    hexError.value = null
  },
  { immediate: true },
)
function applyHex(text: string, strict: boolean) {
  if (!text) return
  const c = parseColor(text)
  if (!c) {
    if (strict) hexError.value = t.value.invalidHex
    return
  }
  if (!props.alpha) c.a = 1
  hexError.value = null
  if (!sameColor(c, rgba.value) || model.value == null) set(hsvFromColor(c, hsv.value), true)
}
function onHexKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.isComposing && (e.target as Element).matches('input.wk-field__input')) applyHex(hexText.value, true)
}

/* ── Eyedropper ────────────────────────────────────────────────────────── */

type EyeDropperCtor = new () => { open: () => Promise<{ sRGBHex: string }> }
const dropperSupported = ref(false)
onMounted(() => (dropperSupported.value = typeof window !== 'undefined' && 'EyeDropper' in window))
async function pickFromScreen() {
  if (!interactive.value) return
  try {
    const Ctor = (window as unknown as { EyeDropper: EyeDropperCtor }).EyeDropper
    const { sRGBHex } = await new Ctor().open()
    const c = resolve(sRGBHex)
    if (c) set(hsvFromColor({ ...c, a: props.alpha ? hsv.value.a : 1 }, hsv.value), true)
  } catch {
    // Esc or a click outside cancels: nothing to do.
  }
}

/* ── Swatches ──────────────────────────────────────────────────────────── */

const swatchItems = computed(() =>
  props.swatches.map((s) => {
    const value = typeof s === 'string' ? s : s.value
    const color = resolve(value)
    return { value, label: (typeof s === 'string' ? undefined : s.label) ?? value, color, light: color ? relativeLuminance(formatColor(color, 'hex', false)) > 0.4 : true }
  }),
)
const isSelected = (c: Rgba | null) => model.value != null && sameColor(c, rgba.value)
function pick(c: Rgba | null) {
  if (!c || !interactive.value) return
  set(hsvFromColor({ ...c, a: props.alpha ? c.a : 1 }, hsv.value), true)
}
function onSwatchKey(e: KeyboardEvent, c: Rgba | null) {
  if (e.key !== 'Enter' && e.key !== ' ') return
  e.preventDefault()
  pick(c)
}
const roving = useRovingFocus(swatchList, {
  orientation: 'both',
  items: '[role="option"]',
  preferred: () => swatchList.value?.querySelector('[aria-selected="true"]'),
  enabled: () => !props.disabled,
})

/* ── Focus ─────────────────────────────────────────────────────────────── */

function onFocusIn(e: FocusEvent) {
  if (!root.value?.contains(e.relatedTarget as Node | null)) emit('focus', e)
}
function onFocusOut(e: FocusEvent) {
  if (focusLeaves(e, root.value)) emit('blur', e)
  keyed.value = null
}
function onThumbFocus(part: Part, e: FocusEvent) {
  let visible = false
  try {
    visible = (e.target as HTMLElement).matches(':focus-visible')
  } catch {
    // an engine without :focus-visible: the ring shows from the first key
  }
  keyed.value = visible ? part : null
}

/* ── View ──────────────────────────────────────────────────────────────── */

const pct = (v: number) => Math.round(v * 100)
const style = computed(() => ({
  '--_hue': String(Math.round(hsv.value.h * 10) / 10),
  '--_x': `${hsv.value.s * 100}%`,
  '--_y': `${(1 - hsv.value.v) * 100}%`,
  '--_h': `${(hsv.value.h / 360) * 100}%`,
  '--_a': `${hsv.value.a * 100}%`,
  '--_color': formatColor(rgba.value, 'rgb', true),
  '--_opaque': formatColor(rgba.value, 'rgb', false),
}))
const thumbTab = computed(() => (props.disabled ? -1 : 0))
const sliderAria = computed(() => ({
  'aria-disabled': props.disabled ? ('true' as const) : undefined,
  'aria-readonly': props.readonly ? ('true' as const) : undefined,
}))

defineExpose({ focus: (options?: FocusOptions) => focusInto(root.value, options) })
</script>

<template>
  <div
    ref="root"
    role="group"
    :aria-label="label"
    :aria-busy="loading ? 'true' : undefined"
    :aria-disabled="disabled ? 'true' : undefined"
    :class="[
      'wk-color-picker',
      {
        'wk-color-picker--disabled': disabled,
        'wk-color-picker--readonly': readonly,
        'wk-color-picker--dragging': dragging,
      },
    ]"
    :style="style"
    @focusin="onFocusIn"
    @focusout="onFocusOut"
  >
    <WProgress v-if="loading" class="wk-color-picker__progress" indeterminate :label="t.loading" :thickness="4" hide-stop />

    <div
      v-if="!hideArea"
      ref="areaEl"
      class="wk-color-picker__area"
      @pointerdown="onDown('area', $event)"
      @pointermove="onMove('area', $event)"
      @pointerup="onUp('area', $event)"
      @pointercancel="onCancel('area', $event)"
      @lostpointercapture="onLostCapture('area', $event)"
    >
      <div
        :class="['wk-color-picker__thumb', { 'wk-color-picker__thumb--active': dragging === 'area', 'wk-color-picker__thumb--keyboard': keyed === 'area' }]"
        role="slider"
        :tabindex="thumbTab"
        :aria-label="t.area"
        aria-roledescription="2D slider"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="pct(hsv.s)"
        :aria-valuetext="`${t.saturation} ${pct(hsv.s)}%, ${t.brightness} ${pct(hsv.v)}%`"
        v-bind="sliderAria"
        @keydown="onKey('area', $event)"
        @focus="onThumbFocus('area', $event)"
      />
    </div>

    <div v-if="!hideSliders || !hideInputs" class="wk-color-picker__controls">
      <div v-if="!hideSliders" class="wk-color-picker__preview" aria-hidden="true" />
      <div v-if="!hideSliders" class="wk-color-picker__sliders">
        <div
          ref="hueEl"
          class="wk-color-picker__slider wk-color-picker__slider--hue"
          @pointerdown="onDown('hue', $event)"
          @pointermove="onMove('hue', $event)"
          @pointerup="onUp('hue', $event)"
          @pointercancel="onCancel('hue', $event)"
          @lostpointercapture="onLostCapture('hue', $event)"
        >
          <div
            :class="['wk-color-picker__thumb', { 'wk-color-picker__thumb--active': dragging === 'hue', 'wk-color-picker__thumb--keyboard': keyed === 'hue' }]"
            role="slider"
            :tabindex="thumbTab"
            :aria-label="t.hue"
            aria-valuemin="0"
            aria-valuemax="360"
            :aria-valuenow="Math.round(hsv.h)"
            :aria-valuetext="`${Math.round(hsv.h)}°`"
            v-bind="sliderAria"
            @keydown="onKey('hue', $event)"
            @focus="onThumbFocus('hue', $event)"
          />
        </div>
        <div
          v-if="alpha"
          ref="alphaEl"
          class="wk-color-picker__slider wk-color-picker__slider--alpha"
          @pointerdown="onDown('alpha', $event)"
          @pointermove="onMove('alpha', $event)"
          @pointerup="onUp('alpha', $event)"
          @pointercancel="onCancel('alpha', $event)"
          @lostpointercapture="onLostCapture('alpha', $event)"
        >
          <div
            :class="['wk-color-picker__thumb', { 'wk-color-picker__thumb--active': dragging === 'alpha', 'wk-color-picker__thumb--keyboard': keyed === 'alpha' }]"
            role="slider"
            :tabindex="thumbTab"
            :aria-label="t.alpha"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="pct(hsv.a)"
            :aria-valuetext="`${pct(hsv.a)}%`"
            v-bind="sliderAria"
            @keydown="onKey('alpha', $event)"
            @focus="onThumbFocus('alpha', $event)"
          />
        </div>
      </div>
      <div v-if="!hideInputs" class="wk-color-picker__inputs" @keydown="onHexKeydown">
        <WMaskInput
          v-model="hexText"
          class="wk-color-picker__hex"
          :mask="hexMask"
          :tokens="hexTokens"
          :label="t.hex"
          :error="hexError ?? undefined"
          variant="outlined"
          size="xs"
          placeholder=""
          return-masked
          allow-incomplete
          :format-hint="false"
          :disabled="disabled"
          :readonly="readonly"
          @complete="applyHex($event, false)"
          @blur="applyHex(hexText, true)"
        />
        <button
          v-if="eyeDropper && dropperSupported"
          type="button"
          class="wk-color-picker__eyedropper"
          :aria-label="t.eyeDropper"
          :disabled="disabled || readonly"
          @click="pickFromScreen"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 21v-4.25l9.05-9.05-1.45-1.4 1.45-1.4 1.95 1.95 3.1-3.1q.3-.3.72-.3t.73.3l2.8 2.8q.3.3.3.72t-.3.73l-3.1 3.1 1.95 1.95-1.4 1.45-1.45-1.45L7.25 21Zm2-2h1.4l8.5-8.5-1.4-1.4L5 17.6Z" /></svg>
        </button>
      </div>
    </div>

    <div
      v-if="swatchItems.length"
      ref="swatchList"
      class="wk-color-picker__swatches"
      role="listbox"
      :aria-label="t.swatches"
      aria-orientation="horizontal"
      :aria-disabled="disabled ? 'true' : undefined"
      :aria-readonly="readonly ? 'true' : undefined"
      @keydown="roving.onKeydown"
      @focusin="roving.onFocusIn"
    >
      <div
        v-for="(s, i) in swatchItems"
        :key="`${s.value}-${i}`"
        role="option"
        :aria-selected="isSelected(s.color) ? 'true' : 'false'"
        :aria-label="s.label"
        :aria-disabled="disabled || !s.color ? 'true' : undefined"
        :class="['wk-color-picker__swatch', { 'wk-color-picker__swatch--light': s.light }]"
        :style="{ '--_swatch': s.color ? formatColor(s.color, 'rgb', true) : 'transparent' }"
        @click="pick(s.color)"
        @keydown="onSwatchKey($event, s.color)"
      >
        <svg v-if="isSelected(s.color)" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m9.55 18-5.7-5.7 1.43-1.42 4.27 4.27 9.18-9.17 1.42 1.42Z" /></svg>
      </div>
    </div>

    <div v-if="$slots.actions" class="wk-color-picker__actions"><slot name="actions" /></div>
    <input v-if="name" type="hidden" :name="name" :value="model ?? ''" />
  </div>
</template>
