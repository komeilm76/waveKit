<script setup lang="ts">
/**
 * WTimePanel (internal) — the M3 time picker panel shared by WTimePicker and WTimeInput's picker:
 * big hour / minute inputs, an AM / PM toggle in 12-hour mode, the clock dial, the range message
 * and Cancel / OK.
 *
 *  - `v-model` is the draft (`{ hour, minute }`, 24-hour); OK emits `confirm` with it snapped to
 *    `step` when it is allowed, Enter in a segment does the same, Cancel emits `cancel`.
 *  - Segments: ↑/↓ (minutes on the `step` grid), typing applies at once (focus selects, so typing
 *    replaces; a complete hour moves on to the minutes); blur shows the applied value again.
 *  - ↑/↓ stop at `bounds` (minutes of the day, inclusive) instead of wrapping past them: 16:30 ↑
 *    with a 17:00 limit gives 17:00, and a further ↑ does nothing. They wrap around midnight only
 *    on a side without a bound. Typing and the dial are not clamped (the range message shows).
 *  - Mounted fresh on every open (the popover / sheet renders it only while open): it starts on
 *    the hour, focuses the hour segment and picks its layout (`auto`: landscape when the portrait
 *    panel would make its scroll container scroll and the window is at least 600 px wide).
 */
import { snapTime, toAsciiDigits, type PlainTime } from '@wavekit/core'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'
import WClockDial from './WClockDial.vue'

defineOptions({ name: 'WTimePanel' })

const model = defineModel<PlainTime>({ required: true })
/**
 * The draft, written through at once: a controlled `v-model` only reads back the new value after
 * the parent re-renders, so two keys handled in one task (fast auto-repeat, a scripted sequence)
 * would both step from the old value. Changes from outside still win.
 */
const local = shallowRef<PlainTime>(model.value)
watch(model, (v) => (local.value = v))
const draft = computed<PlainTime>({
  get: () => local.value,
  set: (v) => {
    local.value = v
    model.value = v
  },
})
const props = withDefaults(
  defineProps<{
    hour12: boolean
    periods: [string, string]
    step?: number
    /** Whether a time may be confirmed (min / max); OK is disabled and the message shown otherwise. */
    allowed?: (t: PlainTime) => boolean
    /** Where ↑/↓ stop: the earliest / latest minute of the day they may reach (inclusive). */
    bounds?: { min?: number; max?: number }
    layout?: 'auto' | 'portrait' | 'landscape'
    labels: { hour: string; minute: string; cancel: string; ok: string; outOfRange: string }
    /** Focus the hour segment when mounted. */
    autofocus?: boolean
  }>(),
  { step: 1, allowed: () => true, bounds: () => ({}), layout: 'auto', autofocus: true },
)
const emit = defineEmits<{ confirm: [value: PlainTime]; cancel: [] }>()

const root = ref<HTMLElement | null>(null)
const uid = useId()
const mode = ref<'hour' | 'minute'>('hour')
const pm = computed(() => draft.value.hour >= 12)
const hourShown = computed(() => (props.hour12 ? draft.value.hour % 12 || 12 : draft.value.hour))
const pad = (n: number) => String(n).padStart(2, '0')
const draftOk = computed(() => props.allowed(draft.value))

function confirm() {
  // Typed minutes may be off the step grid (the dial and arrows never are).
  const v = props.step > 1 ? snapTime(draft.value, props.step) : draft.value
  if (!props.allowed(v)) return
  emit('confirm', v)
}

/* layout */
const landscape = ref(props.layout === 'landscape')
/** The element that scrolls the panel when it is too tall (the popover / sheet surface). */
function scrollBox(el: HTMLElement): HTMLElement | null {
  for (let n = el.parentElement; n; n = n.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(n).overflowY)) return n
  }
  return null
}
let frame = 0
function fitLayout() {
  cancelAnimationFrame(frame)
  if (props.layout !== 'auto') {
    landscape.value = props.layout === 'landscape'
    return
  }
  landscape.value = false
  // Two frames: the surface is mounted and positioned (its max-height applied) by then.
  frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => {
      const box = root.value ? scrollBox(root.value) : null
      if (box && box.scrollHeight > box.clientHeight + 1 && window.innerWidth >= 600) landscape.value = true
    })
  })
}
watch(() => props.layout, fitLayout)

let focusTimer: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  fitLayout()
  // After the surface's own focus handling (popover / dialog) has run.
  if (props.autofocus) focusTimer = setTimeout(() => segmentEl('hour')?.focus(), 0)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  clearTimeout(focusTimer)
})

function setHour(h: number) {
  // dial / input give 1–12 in 12-hour mode: keep the current period
  const hour = props.hour12 ? (h % 12) + (pm.value ? 12 : 0) : h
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

/** What the user is typing into a segment. While set, the segment shows it as typed (a re-render
 * must not turn `1` into `01` mid-entry — maxlength would then block the second digit). */
const editing = ref<{ which: 'hour' | 'minute'; text: string } | null>(null)
const segmentText = (which: 'hour' | 'minute') =>
  editing.value?.which === which ? editing.value.text : which === 'hour' ? pad(hourShown.value) : pad(draft.value.minute)
const segmentEl = (which: 'hour' | 'minute') => root.value?.querySelectorAll<HTMLInputElement>('.wk-time-panel__segment')[which === 'hour' ? 0 : 1]

function onSegmentFocus(e: FocusEvent, which: 'hour' | 'minute') {
  mode.value = which
  editing.value = null
  // Typing replaces the segment instead of appending to it (maxlength 2).
  ;(e.target as HTMLInputElement).select()
}
function onSegmentBlur() {
  editing.value = null // shows the applied value again (an incomplete / invalid entry reverts)
}
function onSegmentKey(e: KeyboardEvent, which: 'hour' | 'minute') {
  if (e.isComposing) return
  const dir = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0
  if (e.key === 'Enter') {
    e.preventDefault()
    editing.value = null
    confirm()
    return
  }
  if (!dir) return
  e.preventDefault()
  editing.value = null
  const now = draft.value.hour * 60 + draft.value.minute
  // Hours move by an hour; minutes along the step grid: 09:07 +15 → 09:15, −15 → 09:00.
  const total =
    which === 'hour' ? now + dir * 60 : dir > 0 ? Math.floor(now / props.step) * props.step + props.step : Math.ceil(now / props.step) * props.step - props.step
  // A clamped value lands on the step grid too (a bound off the grid would snap out of range on OK).
  const m = clampStep(now, total, props.step)
  draft.value = { hour: Math.floor(m / 60), minute: m % 60 }
}
/** `total` (unwrapped minutes) stopped at the bounds, kept on the grid; wraps only past an open side. */
function clampStep(now: number, total: number, grid: number): number {
  const { min, max } = props.bounds
  // Already outside the range (typed, or a dial pick): move freely, the range message is showing.
  const inside = (min === undefined || now >= min) && (max === undefined || now <= max)
  if (inside && max !== undefined && total > max) return Math.max(now, Math.floor(max / grid) * grid)
  if (inside && min !== undefined && total < min) return Math.min(now, Math.ceil(min / grid) * grid)
  return ((total % 1440) + 1440) % 1440
}
function onSegmentInput(e: Event, which: 'hour' | 'minute') {
  if ((e as InputEvent).isComposing) return // applied once the IME commits
  const el = e.target as HTMLInputElement
  const digits = toAsciiDigits(el.value).replace(/\D/g, '').slice(-2)
  if (el.value !== digits) el.value = digits
  editing.value = { which, text: digits }
  if (!digits) return
  const n = Number(digits)
  if (which === 'minute') {
    if (n < 60) draft.value = { ...draft.value, minute: n }
    return
  }
  const lowest = props.hour12 ? 1 : 0
  const highest = props.hour12 ? 12 : 23
  if (n < lowest || n > highest) return
  setHour(n)
  // Complete when no second digit could follow (`7` → 70 is too big) or both are typed: on to minutes.
  if (digits.length === 2 || n * 10 > highest) {
    mode.value = 'minute'
    segmentEl('minute')?.focus()
  }
}

defineExpose({ confirm, focus: () => segmentEl('hour')?.focus() })
</script>

<template>
  <div ref="root" :class="['wk-time-panel', { 'wk-time-panel--landscape': landscape }]">
    <div class="wk-time-panel__display">
      <!-- hh:mm always reads left-to-right (also in RTL); the AM/PM group still follows the page direction -->
      <span class="wk-time-panel__hm">
        <input
          class="wk-time-panel__segment"
          :class="{ 'wk-time-panel__segment--active': mode === 'hour' }"
          inputmode="numeric"
          maxlength="2"
          role="spinbutton"
          :aria-label="labels.hour"
          :aria-valuenow="hourShown"
          :aria-valuemin="hour12 ? 1 : 0"
          :aria-valuemax="hour12 ? 12 : 23"
          :value="segmentText('hour')"
          @focus="onSegmentFocus($event, 'hour')"
          @blur="onSegmentBlur"
          @keydown="onSegmentKey($event, 'hour')"
          @input="onSegmentInput($event, 'hour')"
        />
        <span class="wk-time-panel__colon" aria-hidden="true">:</span>
        <input
          class="wk-time-panel__segment"
          :class="{ 'wk-time-panel__segment--active': mode === 'minute' }"
          inputmode="numeric"
          maxlength="2"
          role="spinbutton"
          :aria-label="labels.minute"
          :aria-valuenow="draft.minute"
          aria-valuemin="0"
          aria-valuemax="59"
          :value="segmentText('minute')"
          @focus="onSegmentFocus($event, 'minute')"
          @blur="onSegmentBlur"
          @keydown="onSegmentKey($event, 'minute')"
          @input="onSegmentInput($event, 'minute')"
        />
      </span>
      <div v-if="hour12" class="wk-time-panel__period" role="group">
        <button type="button" :aria-pressed="!pm" @click="setPeriod(false)">{{ periods[0] }}</button>
        <button type="button" :aria-pressed="pm" @click="setPeriod(true)">{{ periods[1] }}</button>
      </div>
    </div>
    <WClockDial
      :mode="mode"
      :value="mode === 'hour' ? (hour12 ? hourShown : draft.hour) : draft.minute"
      :hour12="hour12"
      :step="step"
      @input="onDialInput"
      @commit="onDialCommit"
    />
    <p v-if="!draftOk" :id="`${uid}-range`" class="wk-support-text wk-support-text--error wk-time-panel__range" role="status">{{ labels.outOfRange }}</p>
    <div class="wk-time-panel__actions">
      <button type="button" class="wk-date-picker__action" @click="emit('cancel')">{{ labels.cancel }}</button>
      <button type="button" class="wk-date-picker__action" :disabled="!draftOk" :aria-describedby="draftOk ? undefined : `${uid}-range`" @click="confirm">{{ labels.ok }}</button>
    </div>
  </div>
</template>
