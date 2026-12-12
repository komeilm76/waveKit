<script setup lang="ts">
/**
 * WTimeInput — a typed time field with a segmented mask (Vuetify's `v-time-input`, the keyboard
 * side of `<input type="time">`). For a field with a clock dial, use WTimePicker.
 *
 *  - Type digits: `930` → `09:30`, `1330` → `13:30`; separators appear on their own, a digit that
 *    can't start a segment is padded (`7` → `07:`), a separator closes a one-digit segment.
 *    12-hour locales: `a` / `p` set AM / PM (the locale's labels are shown). Persian and
 *    Arabic-Indic digits work too.
 *  - ↑ / ↓ change the segment under the caret — hours wrap through the day, minutes move by `step`,
 *    seconds by one, the period flips — and apply at once (kept within `min` / `max`).
 *  - The typed text is applied on blur and Enter (`updateOn`); `09` alone means 09:00. Text that
 *    isn't a time, or is outside `min` / `max`, shows an error and leaves the value as it was.
 *    Without `blur` in `updateOn`, leaving the field puts the value back in it.
 *  - Model: `HH:mm`, or `HH:mm:ss` with `seconds` (like `<input type="time">`); `null` when empty.
 *  - The digits always read left to right (also in RTL pages, aligned to the start there).
 *  - Format hint (`formatHint`, on by default): while you type, the rest of the shape shows in grey
 *    after the text (`09:3` + `-`, then ` --` or the period's label in 12-hour fields), so the
 *    field always says what it still needs.
 *  - `picker`: a clock button (and Alt+↓) opens the WTimePicker panel — dial, hour / minute inputs,
 *    AM / PM — in a popover, or a bottom sheet on phones (`sheet`). OK applies the hours and
 *    minutes (seconds are kept), within `min` / `max`; Cancel / Esc leave the value alone.
 *  - `glass` (or the site-wide setting) makes the field Liquid Glass, like WTextField's; the
 *    calendar / clock surface stays opaque (dense, content-like UI is never glass).
 */
import { dayPeriodNames, fromWallTimeString, formatMaskedTime, maskTime, parseTime, readMaskedTime, segmentAt, segmentRange, snapTime, stepWallTime, timeMaskHint, toWallTimeString, uses12Hour, wallSeconds, type DayPeriod, type PlainTime, type TimeMaskResult, type WallTime } from '@wavekit/core'
import { computed, mergeProps, nextTick, onBeforeUnmount, ref, useAttrs, watch } from 'vue'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'
import WDialog from '../WDialog/WDialog.vue'
import WPopover from '../WPopover/WPopover.vue'
import WTextField from '../WTextField/WTextField.vue'
import WTimePanel from '../WTimePicker/WTimePanel.vue'
import type { FieldSize, FieldVariant } from '../../utils/field.ts'
import type { GlassPreference } from '../../context.ts'

// Attributes (aria-*, data-*, listeners) go to the text field (→ its <input>); class/style to the wrapper.
defineOptions({ name: 'WTimeInput', inheritAttrs: false })

const model = defineModel<string | null>({ default: null })
const props = withDefaults(
  defineProps<{
    label?: string
    helper?: string
    error?: string | boolean
    /** `filled` (default), `outlined`, or `underlined` (a bottom line only: dense forms, inline editing). */
    variant?: FieldVariant
    /** Liquid Glass field (`true` adaptive, `'dark'`); `false` opts out of the site-wide setting. The calendar / clock stays opaque. */
    glass?: GlassPreference
    /** Height: `xs` 40 · `sm` 48 · `md` 56 (default) · `lg` 64 · `xl` 72 px. */
    size?: FieldSize
    locale?: string
    /** 12-hour clock with AM / PM (default: the locale's). */
    hour12?: boolean
    /** A seconds segment (model `HH:mm:ss`). */
    seconds?: boolean
    /** Minutes per ↑ / ↓ step (1, 5, 15…). */
    step?: number
    /** Earliest allowed time, `HH:mm[:ss]` (inclusive). */
    min?: string
    /** Latest allowed time, `HH:mm[:ss]` (inclusive). */
    max?: string
    disabled?: boolean
    /** Focusable and submitted, but not editable. */
    readonly?: boolean
    required?: boolean
    name?: string
    /** Shown while empty (default `--:--`, the shape of the value). */
    placeholder?: string
    /** When typed text becomes the value. Empty: only ↑ / ↓ change it. */
    updateOn?: Array<'blur' | 'enter'>
    /** Grey rest-of-shape hint after the typed text while focused. */
    formatHint?: boolean
    /** A clock button that opens the time picker panel (dial) in a popover / sheet. */
    picker?: boolean
    /** With `picker`: a bottom sheet instead of the popover — on compact windows (`auto`), always or never. */
    sheet?: 'auto' | 'always' | 'never'
    labels?: { invalid?: string; outOfRange?: string; open?: string; hour?: string; minute?: string; cancel?: string; ok?: string }
  }>(),
  { label: undefined, helper: undefined, error: undefined, variant: 'filled', glass: undefined, size: 'md', locale: undefined, hour12: undefined, step: 1, min: undefined, max: undefined, name: undefined, placeholder: undefined, updateOn: () => ['blur', 'enter'], formatHint: true, picker: false, sheet: 'auto', labels: () => ({}) },
)
const emit = defineEmits<{ change: [value: string | null]; blur: [e: FocusEvent] }>()

const is12 = computed(() => props.hour12 ?? uses12Hour(props.locale))
const opts = computed(() => ({ hour12: is12.value, seconds: props.seconds, periods: dayPeriodNames(props.locale) }))

/** `HH:mm[:ss]`, or a lenient `9:00` / `9am`, for the bounds. */
const bound = (v?: string): WallTime | null => {
  if (!v) return null
  const t = fromWallTimeString(v) ?? parseTime(v)
  return t ? { hour: t.hour, minute: t.minute, second: (t as Partial<WallTime>).second ?? 0 } : null
}
const lo = computed(() => bound(props.min))
const hi = computed(() => bound(props.max))
const inRange = (t: WallTime) => (!lo.value || wallSeconds(t) >= wallSeconds(lo.value)) && (!hi.value || wallSeconds(t) <= wallSeconds(hi.value))
const clampTime = (t: WallTime) => (lo.value && wallSeconds(t) < wallSeconds(lo.value) ? lo.value : hi.value && wallSeconds(t) > wallSeconds(hi.value) ? hi.value : t)

const t = computed(() => {
  const show = (b: WallTime | null) => (b ? formatMaskedTime(b, opts.value) : '')
  const a = show(lo.value)
  const b = show(hi.value)
  return {
    invalid: props.labels.invalid ?? `Enter a time like ${is12.value ? `09:30 ${opts.value.periods[0]}` : '21:30'}`,
    outOfRange: props.labels.outOfRange ?? (a && b ? `Choose a time between ${a} and ${b}` : a ? `Choose ${a} or later` : b ? `Choose ${b} or earlier` : ''),
    open: props.labels.open ?? 'Choose time',
    hour: props.labels.hour ?? 'Hour',
    minute: props.labels.minute ?? 'Minute',
    cancel: props.labels.cancel ?? 'Cancel',
    ok: props.labels.ok ?? 'OK',
  }
})

const text = ref('')
const period = ref<DayPeriod | null>(null)
const parseError = ref<string | null>(null)
const wrap = ref<HTMLElement | null>(null)
const input = () => wrap.value?.querySelector<HTMLInputElement>('input.wk-field__input') ?? null

/** Show a value in the field, in its own shape (`9:5` typed → `09:05`). */
function show(value: string | null) {
  const v = fromWallTimeString(value)
  text.value = v ? formatMaskedTime(v, opts.value) : ''
  period.value = v ? (v.hour < 12 ? 'am' : 'pm') : null
  parseError.value = null
}
const reset = () => show(model.value)
watch([model, opts], reset, { immediate: true })

function set(v: string | null) {
  if (v !== model.value) {
    model.value = v
    emit('change', v)
  }
  show(v) // not reset(): the model ref is stale right after the write
}
/** The model's half of the day: what a 12-hour text without AM / PM means. */
const fallbackPeriod = (): DayPeriod => {
  const v = fromWallTimeString(model.value)
  return v && v.hour >= 12 ? 'pm' : 'am'
}
function commit() {
  if (!text.value.trim()) return set(null)
  const v = readMaskedTime(text.value, opts.value, period.value, fallbackPeriod())
  if (!v) return void (parseError.value = t.value.invalid)
  if (!inRange(v)) return void (parseError.value = t.value.outOfRange)
  set(toWallTimeString(v, props.seconds))
}

function apply(el: HTMLInputElement, r: TimeMaskResult) {
  if (el.value !== r.text) el.value = r.text
  text.value = r.text
  period.value = r.period
  if (document.activeElement === el) el.setSelectionRange(r.caret, r.caret)
}
function onInput(e: Event) {
  if ((e as InputEvent).isComposing) return
  const el = e.target as HTMLInputElement
  apply(el, maskTime(el.value, el.selectionStart ?? el.value.length, opts.value, period.value))
}
function onCompositionEnd(e: CompositionEvent) {
  onInput(e)
}

function onKeydown(e: KeyboardEvent) {
  if (e.isComposing) return // Enter confirms the input method's text, not the time
  const el = e.target as HTMLInputElement
  if (e.key === 'Enter') {
    if (props.updateOn.includes('enter') && !props.readonly) commit()
    return
  }
  if (props.picker && e.altKey && e.key === 'ArrowDown') {
    e.preventDefault()
    openPicker()
    return
  }
  if (props.disabled || props.readonly || e.altKey || e.ctrlKey || e.metaKey) return
  const caret = el.selectionStart ?? 0
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault()
    const seg = segmentAt(caret, opts.value)
    const base = readMaskedTime(text.value, opts.value, period.value, fallbackPeriod()) ?? fromWallTimeString(model.value) ?? lo.value ?? { hour: 0, minute: 0, second: 0 }
    const next = clampTime(stepWallTime(base, seg, e.key === 'ArrowUp' ? 1 : -1, props.step))
    set(toWallTimeString(next, props.seconds))
    // keep the stepped segment selected, as a native time input does
    void nextTick(() => {
      const box = input()
      if (!box || document.activeElement !== box) return
      const [a, b] = segmentRange(seg, text.value, opts.value)
      box.setSelectionRange(a, b)
    })
    return
  }
  // Backspace / Delete next to a separator (or the period label) removes the nearest digit — the
  // mask would put the separator straight back otherwise, and nothing would seem to happen. The
  // separators stay only while digits follow (`09:|30` → `00:30`, minutes intact); at the end they
  // go too, so deleting backwards empties the field (`09:` → `0`).
  if ((e.key === 'Backspace' || e.key === 'Delete') && caret === el.selectionEnd) {
    const back = e.key === 'Backspace'
    const v = el.value
    const near = back ? v[caret - 1] : v[caret]
    if (near === undefined || /\d/.test(near)) return
    let at = back ? caret - 1 : caret
    while (at >= 0 && at < v.length && !/\d/.test(v[at]!)) at += back ? -1 : 1
    if (at < 0 || at >= v.length) return
    e.preventDefault()
    const after = v.slice(at + 1)
    const raw = v.slice(0, at) + (/\d/.test(back ? v.slice(caret) : after) ? after : '')
    apply(el, maskTime(raw, at, opts.value, period.value))
  }
}

function onBlur(e: FocusEvent) {
  focused.value = false
  if (props.updateOn.includes('blur') && !props.readonly) commit()
  else reset()
  emit('blur', e)
}

/* Format hint: an overlay over the input — the typed text (invisible) followed by the rest of the
   shape, in the input's own font, so the hint starts exactly where the text ends. */
const focused = ref(false)
const hintText = computed(() => (props.formatHint ? timeMaskHint(text.value, opts.value, period.value) : ''))
const hintShown = computed(() => focused.value && !props.readonly && !props.disabled && !!text.value && !!hintText.value)
const hintBox = ref<Record<string, string>>({})
const hintEl = ref<HTMLElement | null>(null)
/**
 * Room reserved after the text in an end-aligned field (an RTL page: the dir="ltr" input hugs the
 * right edge, so the hint needs space there). It is padding on the right plus an equal negative
 * margin on the (empty) left, so the input's outer size — and the field's — never changes.
 */
let reserved = 0
function reserve(el: HTMLInputElement, px: number) {
  reserved = px
  el.style.paddingRight = px ? `calc(${basePad} + ${px}px)` : ''
  el.style.marginLeft = px ? `${-px}px` : ''
}
let basePad = '0px'
function placeHint() {
  const el = input()
  const box = wrap.value
  if (!el || !box) return
  if (!hintShown.value) {
    if (reserved) reserve(el, 0)
    return
  }
  const cs = getComputedStyle(el)
  if (!reserved) basePad = cs.paddingRight || '0px'
  // The input's box without the reserved room.
  const ir = el.getBoundingClientRect()
  const wr = box.getBoundingClientRect()
  const endAligned = cs.textAlign === 'end' || cs.textAlign === 'right'
  hintBox.value = {
    left: `${ir.left - wr.left + reserved}px`,
    top: `${ir.top - wr.top}px`,
    width: `${ir.width - reserved}px`,
    height: `${ir.height}px`,
    // Longhands: the `font` shorthand reads back empty in Chrome when it can't express every part.
    fontFamily: cs.fontFamily,
    fontSize: cs.fontSize,
    fontWeight: cs.fontWeight,
    fontStyle: cs.fontStyle,
    letterSpacing: cs.letterSpacing,
    paddingLeft: cs.paddingLeft,
    paddingRight: basePad,
    justifyContent: endAligned ? 'flex-end' : 'flex-start',
  }
  reserve(el, endAligned ? (hintEl.value?.offsetWidth ?? 0) : 0)
}
watch([hintShown, hintText, text], () => nextTick(placeHint), { flush: 'post' })
/* The field can change size while the hint shows (rotation, a resized window, a web font
   arriving): place it again. Reserving room never changes the outer size, so this cannot loop. */
let hintRo: ResizeObserver | null = null
watch(hintShown, (on) => {
  hintRo?.disconnect()
  hintRo = null
  if (on && wrap.value && typeof ResizeObserver !== 'undefined') {
    hintRo = new ResizeObserver(() => placeHint())
    hintRo.observe(wrap.value)
  }
})
onBeforeUnmount(() => hintRo?.disconnect())
function onFocus() {
  focused.value = true
}

/* Picker: the WTimePicker panel in a popover (or a sheet on phones). */
const sizeClass = useWindowSizeClass()
const asSheet = computed(() => props.sheet === 'always' || (props.sheet === 'auto' && sizeClass.value === 'compact'))
const open = ref(false)
const draft = ref<PlainTime>({ hour: 9, minute: 0 })
/** The seconds of the value: the panel has no seconds segment, so OK keeps them. */
const keptSecond = ref(0)
const withSecond = (v: PlainTime): WallTime => ({ hour: v.hour, minute: v.minute, second: props.seconds ? keptSecond.value : 0 })
function openPicker() {
  if (props.disabled || props.readonly || !props.picker) return
  if (text.value !== (model.value ? formatMaskedTime(fromWallTimeString(model.value)!, opts.value) : '')) commit()
  const v = fromWallTimeString(model.value)
  const now = new Date()
  keptSecond.value = v?.second ?? 0
  let start: WallTime = v ?? { ...snapTime({ hour: now.getHours(), minute: now.getMinutes() }, Math.max(1, props.step)), second: 0 }
  // Start inside the range so OK is usable straight away.
  start = clampTime(start)
  draft.value = { hour: start.hour, minute: start.minute }
  open.value = true
}
async function closePicker(returnFocus = true) {
  open.value = false
  if (returnFocus) {
    await nextTick()
    input()?.focus()
  }
}
const allowed = (v: PlainTime) => inRange(withSecond(v))
/** Where the panel's ↑/↓ stop: the first / last minute whose time (with the kept second) is in range. */
const bounds = computed(() => {
  const s = props.seconds ? keptSecond.value : 0
  return {
    min: lo.value ? Math.ceil((wallSeconds(lo.value) - s) / 60) : undefined,
    max: hi.value ? Math.floor((wallSeconds(hi.value) - s) / 60) : undefined,
  }
})
function confirmPicked(v: PlainTime) {
  set(toWallTimeString(withSecond(v), props.seconds))
  void closePicker()
}

const attrs = useAttrs()
/** To the <input> (through WTextField), merged with the caller's: their listeners run too. */
const inputAttrs = computed(() =>
  mergeProps(
    { ...attrs, class: undefined, style: undefined },
    { dir: 'ltr', inputmode: is12.value ? 'text' : 'numeric', spellcheck: 'false', onInput, onCompositionend: onCompositionEnd, onKeydown, onFocus },
  ),
)
const shownError = computed(() => props.error || parseError.value || undefined)
const shape = computed(() => props.placeholder ?? `--:--${props.seconds ? ':--' : ''}${is12.value ? ' --' : ''}`)

defineExpose({ focus: () => input()?.focus(), open: openPicker, close: () => closePicker() })
</script>

<template>
  <div ref="wrap" :class="['wk-time-input', $attrs.class]" :style="($attrs.style as any)">
    <WTextField
      v-bind="inputAttrs"
      v-model="text"
      :label="label"
      :helper="helper"
      :error="shownError"
      :variant="variant"
      :glass="glass"
      :size="size"
      :placeholder="shape"
      :disabled="disabled"
      :readonly="readonly"
      :required="required"
      autocomplete="off"
      @blur="onBlur"
    >
      <template v-if="picker" #trailing>
        <button type="button" class="wk-date-picker__toggle" :aria-label="t.open" aria-haspopup="dialog" :aria-expanded="open" :disabled="disabled || readonly" @click="open ? closePicker() : openPicker()">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m15.3 16.7 1.4-1.4-3.7-3.7V7h-2v5.4ZM12 22q-2.08 0-3.9-.79t-3.18-2.14q-1.35-1.35-2.14-3.17Q2 14.08 2 12t.79-3.9q.78-1.82 2.14-3.18Q6.27 3.58 8.1 2.8 9.92 2 12 2t3.9.79q1.82.79 3.18 2.14 1.35 1.35 2.14 3.17Q22 9.92 22 12t-.79 3.9q-.79 1.82-2.14 3.18-1.35 1.35-3.17 2.14Q14.08 22 12 22Zm0-2q3.33 0 5.66-2.34Q20 15.33 20 12t-2.34-5.66Q15.33 4 12 4T6.34 6.34Q4 8.67 4 12t2.34 5.66Q8.67 20 12 20Z" fill="currentColor" />
          </svg>
        </button>
      </template>
    </WTextField>
    <div v-if="hintShown" class="wk-time-input__hint" aria-hidden="true" :style="hintBox">
      <span class="wk-time-input__typed">{{ text }}</span><span ref="hintEl">{{ hintText }}</span>
    </div>
    <input v-if="name" type="hidden" :name="name" :value="model ?? ''" />

    <component
      :is="asSheet ? WDialog : WPopover"
      v-if="picker"
      v-bind="asSheet ? { sheet: 'always', title: label ?? t.open, hideClose: true } : { anchor: wrap, label: label ?? t.open, autoFocus: false, surfaceClass: 'wk-date-picker__popover' }"
      :open="open"
      @update:open="(v: boolean) => !v && closePicker(asSheet)"
    >
      <WTimePanel
        v-model="draft"
        :hour12="is12"
        :periods="opts.periods"
        :step="step"
        :allowed="allowed"
        :bounds="bounds"
        :labels="t"
        @confirm="confirmPicked"
        @cancel="closePicker()"
      />
    </component>
  </div>
</template>
