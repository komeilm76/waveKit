<script setup lang="ts">
/**
 * WTimePicker — a time field you can type into (`9`, `930`, `1:30 pm`, `13:30`…) with a
 * picker panel: big hour/minute inputs, an AM/PM toggle in 12-hour locales, and a touch
 * clock dial (drag the hand; it switches to minutes after you pick the hour, as in M3).
 *
 * Keyboard: in the panel, ↑/↓ change the focused segment (minutes by `step`, on the step grid).
 * They stop at `min` / `max` (on the step grid) instead of wrapping past them, as in WTimeInput;
 * with no bound on a side they wrap around midnight (in 12-hour mode the period flips at noon).
 * Typing digits applies them as you type (focus selects the segment, so typing replaces it); a
 * complete hour (`11`, or `7` in 12-hour mode) moves on to the minutes, and Enter confirms what
 * was typed. The 12/24-hour cycle follows the locale unless `hour12` is given.
 * Escape, Cancel and OK close the panel and give focus back to what opened it: the field, or the
 * clock button after pressing it (the field when unknown).
 * Layout: portrait (display above the dial), or landscape (display beside the dial, M3) when the
 * portrait panel does not fit the space the popover gets (`layout="auto"`). Cancel/OK stay in view
 * even when the panel has to scroll.
 * Model: `HH:mm` (like `<input type="time">`). `min`/`max` bound it within one day (no wrap past
 * midnight): a typed time outside the range shows an error, and the panel's OK is disabled.
 *  - `glass` (or the site-wide setting) makes the field Liquid Glass, like WTextField's; the
 *    calendar / clock surface stays opaque (dense, content-like UI is never glass).
 */
import { dayPeriodNames, formatTime, fromISOTime, parseTime, snapTime, toISOTime, uses12Hour, type PlainTime } from '@wavekit/core'
import { computed, nextTick, ref, watch } from 'vue'
import { focusLeaves } from '../../utils/focus.ts'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'
import WDialog from '../WDialog/WDialog.vue'
import WPopover from '../WPopover/WPopover.vue'
import WTextField from '../WTextField/WTextField.vue'
import WTimePanel from './WTimePanel.vue'
import type { FieldSize, FieldVariant } from '../../utils/field.ts'
import type { GlassPreference } from '../../context.ts'

// Attributes (aria-*, data-*, listeners) go to the text field (→ its <input>); class/style to the wrapper.
defineOptions({ name: 'WTimePicker', inheritAttrs: false })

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
    hour12?: boolean
    /** Minute granularity (1, 5, 15…). */
    step?: number
    /** Earliest allowed time, `HH:mm` (inclusive). */
    min?: string
    /** Latest allowed time, `HH:mm` (inclusive). */
    max?: string
    disabled?: boolean
    /** Focusable and submitted, but not editable (like WDatePicker). */
    readonly?: boolean
    required?: boolean
    name?: string
    sheet?: 'auto' | 'always' | 'never'
    labels?: { open?: string; hour?: string; minute?: string; invalid?: string; outOfRange?: string; cancel?: string; ok?: string }
    /** Panel layout: `auto` (landscape when portrait does not fit), or always `portrait` / `landscape`. */
    layout?: 'auto' | 'portrait' | 'landscape'
  }>(),
  { label: undefined, helper: undefined, error: undefined, variant: 'filled', glass: undefined, size: 'md', locale: undefined, hour12: undefined, step: 1, min: undefined, max: undefined, disabled: false, readonly: false, required: false, name: undefined, sheet: 'auto', labels: () => ({}), layout: 'auto' },
)
const emit = defineEmits<{ change: [value: string | null]; blur: [e: FocusEvent] }>()

const t = computed(() => ({
  open: props.labels.open ?? 'Choose time',
  hour: props.labels.hour ?? 'Hour',
  minute: props.labels.minute ?? 'Minute',
  invalid: props.labels.invalid ?? 'Enter a time like 9:30 or 21:30',
  outOfRange: props.labels.outOfRange ?? rangeText(),
  cancel: props.labels.cancel ?? 'Cancel',
  ok: props.labels.ok ?? 'OK',
}))
// Normalised bounds ('9:00' → '09:00') so plain string comparison orders them.
const norm = (v?: string) => {
  const p = v ? (fromISOTime(v) ?? parseTime(v)) : null
  return p ? toISOTime(p) : undefined
}
const lo = computed(() => norm(props.min))
const hi = computed(() => norm(props.max))
const inRange = (iso: string) => (!lo.value || iso >= lo.value) && (!hi.value || iso <= hi.value)
const minuteOf = (iso?: string) => (iso ? Number(iso.slice(0, 2)) * 60 + Number(iso.slice(3, 5)) : undefined)
/** Where the panel's ↑/↓ stop (minutes of the day). */
const bounds = computed(() => ({ min: minuteOf(lo.value), max: minuteOf(hi.value) }))
function rangeText() {
  const a = lo.value && display(lo.value)
  const b = hi.value && display(hi.value)
  return a && b ? `Choose a time between ${a} and ${b}` : a ? `Choose ${a} or later` : b ? `Choose ${b} or earlier` : ''
}
const is12 = computed(() => props.hour12 ?? uses12Hour(props.locale))
const periods = computed(() => dayPeriodNames(props.locale))
const sizeClass = useWindowSizeClass()
const asSheet = computed(() => props.sheet === 'always' || (props.sheet === 'auto' && sizeClass.value === 'compact'))

const display = (iso: string | null) => {
  const v = fromISOTime(iso)
  return v ? formatTime(v, props.locale, is12.value).replace(/\u202f/g, ' ') : ''
}
const text = ref(display(model.value))
const parseError = ref<string | null>(null)
watch(model, (v) => {
  text.value = display(v)
  parseError.value = null
})

function set(v: string | null) {
  if (v === model.value) return
  model.value = v
  emit('change', v)
}
function commitText() {
  const raw = text.value.trim()
  if (!raw) {
    parseError.value = null
    return set(null)
  }
  const v = parseTime(raw)
  if (!v) {
    parseError.value = t.value.invalid
    return
  }
  parseError.value = null
  const iso = toISOTime(props.step > 1 ? snapTime(v, props.step) : v)
  if (!inRange(iso)) {
    parseError.value = t.value.outOfRange
    return
  }
  set(iso)
  text.value = display(iso)
}

/* panel state */
const wrap = ref<HTMLElement | null>(null)
const open = ref(false)
const draft = ref<PlainTime>({ hour: 9, minute: 0 })
const input = () => wrap.value?.querySelector<HTMLInputElement>('.wk-field input')

/** What had focus inside the field when the panel opened. */
let opener: HTMLElement | null = null
function restoreFocus() {
  ;(opener?.isConnected ? opener : input())?.focus()
}
function show() {
  if (props.disabled || props.readonly) return
  commitText()
  draft.value = fromISOTime(model.value) ?? snapTime({ hour: new Date().getHours(), minute: new Date().getMinutes() }, Math.max(1, props.step))
  // Start inside the range so OK is usable straight away.
  if (lo.value && toISOTime(draft.value) < lo.value) draft.value = fromISOTime(lo.value)!
  else if (hi.value && toISOTime(draft.value) > hi.value) draft.value = fromISOTime(hi.value)!
  // Focus goes back where the panel was opened from: the field after Alt+↓, the toggle after pressing
  // it (Safari does not focus a clicked button: then the field).
  const a = document.activeElement
  opener = a instanceof HTMLElement && a !== document.body && wrap.value?.contains(a) ? a : null
  open.value = true // the panel mounts fresh: hour mode, focus on the hour, layout picked
}
async function close(returnFocus = true) {
  open.value = false
  if (returnFocus) {
    await nextTick()
    restoreFocus()
  } else {
    // Dismissed from outside: focus left from the teleported panel, which the root's focusout
    // never sees. Report the field's blur here (once), for the form's touched state.
    await nextTick()
    if (!wrap.value?.contains(document.activeElement)) emit('blur', new FocusEvent('blur'))
  }
}
const allowed = (v: PlainTime) => inRange(toISOTime(v))
function confirm(v: PlainTime) {
  set(toISOTime(v))
  void close()
}
function onKeydown(e: KeyboardEvent) {
  if (e.target === input()) {
    if (e.key === 'Enter' && !e.isComposing) commitText()
    else if (e.key === 'ArrowDown' && e.altKey) {
      e.preventDefault()
      show()
    }
  }
}
/** The input's blur commits typed text; the field's `blur` waits until focus leaves the whole field. */
function onInputBlur() {
  commitText()
}
/** One `blur` per field: not when focus moves to the toggle button or into the open panel. */
function onFocusout(e: FocusEvent) {
  if (!open.value && focusLeaves(e, wrap.value)) emit('blur', e)
}
const shownError = computed(() => props.error || parseError.value || undefined)

defineExpose({ focus: () => input()?.focus(), open: show, close: () => close() })
</script>

<template>
  <div ref="wrap" :class="['wk-time-picker', $attrs.class]" :style="($attrs.style as any)" @keydown="onKeydown" @focusout="onFocusout">
    <WTextField
      v-bind="{ ...$attrs, class: undefined, style: undefined }"
      v-model="text"
      :label="label"
      :helper="helper"
      :error="shownError"
      :variant="variant"
      :glass="glass"
      :size="size"
      :placeholder="is12 ? '9:30 AM' : '21:30'"
      :disabled="disabled"
      :readonly="readonly"
      :required="required"
      autocomplete="off"
      @blur="onInputBlur"
    >
      <template #trailing>
        <button type="button" class="wk-date-picker__toggle" :aria-label="t.open" aria-haspopup="dialog" :aria-expanded="open" :disabled="disabled || readonly" @click="open ? close() : show()">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m15.3 16.7 1.4-1.4-3.7-3.7V7h-2v5.4ZM12 22q-2.08 0-3.9-.79t-3.18-2.14q-1.35-1.35-2.14-3.17Q2 14.08 2 12t.79-3.9q.78-1.82 2.14-3.18Q6.27 3.58 8.1 2.8 9.92 2 12 2t3.9.79q1.82.79 3.18 2.14 1.35 1.35 2.14 3.17Q22 9.92 22 12t-.79 3.9q-.79 1.82-2.14 3.18-1.35 1.35-3.17 2.14Q14.08 22 12 22Zm0-2q3.33 0 5.66-2.34Q20 15.33 20 12t-2.34-5.66Q15.33 4 12 4T6.34 6.34Q4 8.67 4 12t2.34 5.66Q8.67 20 12 20Z" fill="currentColor" />
          </svg>
        </button>
      </template>
    </WTextField>
    <input v-if="name" type="hidden" :name="name" :value="model ?? ''" />

    <component
      :is="asSheet ? WDialog : WPopover"
      v-bind="asSheet ? { sheet: 'always', title: label ?? t.open, hideClose: true } : { anchor: wrap, label: label ?? t.open, autoFocus: false, surfaceClass: 'wk-date-picker__popover', glass: false }"
      :open="open"
      @update:open="(v: boolean) => !v && close(asSheet)"
      @close="(reason: string) => reason === 'esc' && restoreFocus()"
    >
      <WTimePanel
        v-model="draft"
        :hour12="is12"
        :periods="periods"
        :step="step"
        :allowed="allowed"
        :bounds="bounds"
        :layout="layout"
        :labels="t"
        @confirm="confirm"
        @cancel="close()"
      />
    </component>
  </div>
</template>
