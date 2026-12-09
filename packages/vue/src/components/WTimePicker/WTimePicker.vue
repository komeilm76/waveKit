<script setup lang="ts">
/**
 * WTimePicker — a time field you can type into (`9`, `930`, `1:30 pm`, `13:30`…) with a
 * picker panel: big hour/minute inputs, an AM/PM toggle in 12-hour locales, and a touch
 * clock dial (drag the hand; it switches to minutes after you pick the hour, as in M3).
 *
 * Keyboard: in the panel, ↑/↓ change the focused segment (minutes by `step`), typing digits
 * works, Enter confirms. The 12/24-hour cycle follows the locale unless `hour12` is given.
 * Model: `HH:mm` (like `<input type="time">`). `min`/`max` bound it within one day (no wrap past
 * midnight): a typed time outside the range shows an error, and the panel's OK is disabled.
 */
import { dayPeriodNames, formatTime, fromISOTime, parseTime, snapTime, toISOTime, uses12Hour, type PlainTime } from '@wavekit/core'
import { computed, nextTick, ref, useId, watch } from 'vue'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'
import WDialog from '../WDialog/WDialog.vue'
import WPopover from '../WPopover/WPopover.vue'
import WTextField from '../WTextField/WTextField.vue'
import WClockDial from './WClockDial.vue'

// Attributes (aria-*, data-*, listeners) go to the text field (→ its <input>); class/style to the wrapper.
defineOptions({ name: 'WTimePicker', inheritAttrs: false })

const model = defineModel<string | null>({ default: null })
const props = withDefaults(
  defineProps<{
    label?: string
    helper?: string
    error?: string | boolean
    variant?: 'filled' | 'outlined'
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
  }>(),
  { label: undefined, helper: undefined, error: undefined, variant: 'filled', locale: undefined, hour12: undefined, step: 1, min: undefined, max: undefined, disabled: false, readonly: false, required: false, name: undefined, sheet: 'auto', labels: () => ({}) },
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
function rangeText() {
  const a = lo.value && display(lo.value)
  const b = hi.value && display(hi.value)
  return a && b ? `Choose a time between ${a} and ${b}` : a ? `Choose ${a} or later` : b ? `Choose ${b} or earlier` : ''
}
const is12 = computed(() => props.hour12 ?? uses12Hour(props.locale))
const periods = computed(() => dayPeriodNames(props.locale))
const panelId = `wk-time-panel-${useId()}`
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
const panel = ref<HTMLElement | null>(null)
const open = ref(false)
const draft = ref<PlainTime>({ hour: 9, minute: 0 })
const mode = ref<'hour' | 'minute'>('hour')
const input = () => wrap.value?.querySelector<HTMLInputElement>('.wk-field input')

const pm = computed(() => draft.value.hour >= 12)
const hourShown = computed(() => (is12.value ? draft.value.hour % 12 || 12 : draft.value.hour))
const pad = (n: number) => String(n).padStart(2, '0')

function show() {
  if (props.disabled || props.readonly) return
  commitText()
  draft.value = fromISOTime(model.value) ?? snapTime({ hour: new Date().getHours(), minute: new Date().getMinutes() }, Math.max(1, props.step))
  // Start inside the range so OK is usable straight away.
  if (lo.value && toISOTime(draft.value) < lo.value) draft.value = fromISOTime(lo.value)!
  else if (hi.value && toISOTime(draft.value) > hi.value) draft.value = fromISOTime(hi.value)!
  mode.value = 'hour'
  open.value = true
  void nextTick(() => setTimeout(() => panel.value?.querySelector<HTMLInputElement>('.wk-time-panel__segment')?.focus(), 0))
}
async function close(returnFocus = true) {
  open.value = false
  if (returnFocus) {
    await nextTick()
    input()?.focus()
  }
}
const draftOk = computed(() => inRange(toISOTime(draft.value)))
function confirm() {
  if (!draftOk.value) return
  set(toISOTime(draft.value))
  void close()
}
function setHour(h: number) {
  // dial / input give 1–12 in 12-hour mode: keep the current period
  const hour = is12.value ? (h % 12) + (pm.value ? 12 : 0) : h
  draft.value = { ...draft.value, hour }
}
function setPeriod(isPm: boolean) {
  if (isPm !== pm.value) draft.value = { ...draft.value, hour: (draft.value.hour + 12) % 24 }
}
function onDialCommit(v: number) {
  if (mode.value === 'hour') {
    setHour(v)
    mode.value = 'minute'
  } else draft.value = { ...draft.value, minute: v }
}
function onDialInput(v: number) {
  if (mode.value === 'hour') setHour(v)
  else draft.value = { ...draft.value, minute: v }
}
function onSegmentKey(e: KeyboardEvent, which: 'hour' | 'minute') {
  const dir = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0
  if (e.key === 'Enter') {
    e.preventDefault()
    confirm()
    return
  }
  if (!dir) return
  e.preventDefault()
  if (which === 'hour') draft.value = { ...draft.value, hour: (draft.value.hour + dir + 24) % 24 }
  else {
    const total = draft.value.hour * 60 + draft.value.minute + dir * props.step
    draft.value = snapTime({ hour: 0, minute: ((total % 1440) + 1440) % 1440 }, 1)
  }
}
function onSegmentInput(e: Event, which: 'hour' | 'minute') {
  const el = e.target as HTMLInputElement
  const n = Number(el.value.replace(/\D/g, '').slice(-2))
  if (Number.isNaN(n)) return
  if (which === 'hour') {
    const max = is12.value ? 12 : 23
    if (n <= max && (!is12.value || n >= 1)) setHour(n)
  } else if (n < 60) draft.value = { ...draft.value, minute: n }
  el.value = which === 'hour' ? pad(hourShown.value) : pad(draft.value.minute)
}
function onKeydown(e: KeyboardEvent) {
  if (e.target === input()) {
    if (e.key === 'Enter') commitText()
    else if (e.key === 'ArrowDown' && e.altKey) {
      e.preventDefault()
      show()
    }
  }
}
function onBlur(e: FocusEvent) {
  commitText()
  emit('blur', e)
}
const shownError = computed(() => props.error || parseError.value || undefined)

defineExpose({ focus: () => input()?.focus(), open: show, close: () => close() })
</script>

<template>
  <div ref="wrap" :class="['wk-time-picker', $attrs.class]" :style="($attrs.style as any)" @keydown="onKeydown">
    <WTextField
      v-bind="{ ...$attrs, class: undefined, style: undefined }"
      v-model="text"
      :label="label"
      :helper="helper"
      :error="shownError"
      :variant="variant"
      :placeholder="is12 ? '9:30 AM' : '21:30'"
      :disabled="disabled"
      :readonly="readonly"
      :required="required"
      autocomplete="off"
      @blur="onBlur"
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
      v-bind="asSheet ? { sheet: 'always', title: label ?? t.open, hideClose: true } : { anchor: wrap, label: label ?? t.open, autoFocus: false, surfaceClass: 'wk-date-picker__popover' }"
      :open="open"
      @update:open="(v: boolean) => !v && close(asSheet)"
    >
      <div ref="panel" class="wk-time-panel">
        <div class="wk-time-panel__display">
          <!-- hh:mm always reads left-to-right (also in RTL); the AM/PM group still follows the page direction -->
          <span class="wk-time-panel__hm">
          <input
            class="wk-time-panel__segment"
            :class="{ 'wk-time-panel__segment--active': mode === 'hour' }"
            inputmode="numeric"
            maxlength="2"
            role="spinbutton"
            :aria-label="t.hour"
            :aria-valuenow="hourShown"
            :aria-valuemin="is12 ? 1 : 0"
            :aria-valuemax="is12 ? 12 : 23"
            :value="pad(hourShown)"
            @focus="mode = 'hour'"
            @keydown="onSegmentKey($event, 'hour')"
            @change="onSegmentInput($event, 'hour')"
          />
          <span class="wk-time-panel__colon" aria-hidden="true">:</span>
          <input
            class="wk-time-panel__segment"
            :class="{ 'wk-time-panel__segment--active': mode === 'minute' }"
            inputmode="numeric"
            maxlength="2"
            role="spinbutton"
            :aria-label="t.minute"
            :aria-valuenow="draft.minute"
            aria-valuemin="0"
            aria-valuemax="59"
            :value="pad(draft.minute)"
            @focus="mode = 'minute'"
            @keydown="onSegmentKey($event, 'minute')"
            @change="onSegmentInput($event, 'minute')"
          />
          </span>
          <div v-if="is12" class="wk-time-panel__period" role="group">
            <button type="button" :aria-pressed="!pm" @click="setPeriod(false)">{{ periods[0] }}</button>
            <button type="button" :aria-pressed="pm" @click="setPeriod(true)">{{ periods[1] }}</button>
          </div>
        </div>
        <WClockDial
          :mode="mode"
          :value="mode === 'hour' ? (is12 ? hourShown : draft.hour) : draft.minute"
          :hour12="is12"
          :step="step"
          @input="onDialInput"
          @commit="onDialCommit"
        />
        <p v-if="!draftOk" :id="`${panelId}-range`" class="wk-support-text wk-support-text--error wk-time-panel__range" role="status">{{ t.outOfRange }}</p>
        <div class="wk-time-panel__actions">
          <button type="button" class="wk-date-picker__action" @click="close()">{{ t.cancel }}</button>
          <button type="button" class="wk-date-picker__action" :disabled="!draftOk" :aria-describedby="draftOk ? undefined : `${panelId}-range`" @click="confirm">{{ t.ok }}</button>
        </div>
      </div>
    </component>
  </div>
</template>
