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
 */
import { dayPeriodNames, fromWallTimeString, formatMaskedTime, maskTime, parseTime, readMaskedTime, segmentAt, segmentRange, stepWallTime, toWallTimeString, uses12Hour, wallSeconds, type DayPeriod, type TimeMaskResult, type WallTime } from '@wavekit/core'
import { computed, mergeProps, nextTick, ref, useAttrs, watch } from 'vue'
import WTextField from '../WTextField/WTextField.vue'

// Attributes (aria-*, data-*, listeners) go to the text field (→ its <input>); class/style to the wrapper.
defineOptions({ name: 'WTimeInput', inheritAttrs: false })

const model = defineModel<string | null>({ default: null })
const props = withDefaults(
  defineProps<{
    label?: string
    helper?: string
    error?: string | boolean
    variant?: 'filled' | 'outlined'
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
    labels?: { invalid?: string; outOfRange?: string }
  }>(),
  { label: undefined, helper: undefined, error: undefined, variant: 'filled', locale: undefined, hour12: undefined, step: 1, min: undefined, max: undefined, name: undefined, placeholder: undefined, updateOn: () => ['blur', 'enter'], labels: () => ({}) },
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
  if (props.updateOn.includes('blur') && !props.readonly) commit()
  else reset()
  emit('blur', e)
}

const attrs = useAttrs()
/** To the <input> (through WTextField), merged with the caller's: their listeners run too. */
const inputAttrs = computed(() =>
  mergeProps(
    { ...attrs, class: undefined, style: undefined },
    { dir: 'ltr', inputmode: is12.value ? 'text' : 'numeric', spellcheck: 'false', onInput, onCompositionend: onCompositionEnd, onKeydown },
  ),
)
const shownError = computed(() => props.error || parseError.value || undefined)
const shape = computed(() => props.placeholder ?? `--:--${props.seconds ? ':--' : ''}${is12.value ? ' --' : ''}`)

defineExpose({ focus: () => input()?.focus() })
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
      :placeholder="shape"
      :disabled="disabled"
      :readonly="readonly"
      :required="required"
      autocomplete="off"
      @blur="onBlur"
    />
    <input v-if="name" type="hidden" :name="name" :value="model ?? ''" />
  </div>
</template>
