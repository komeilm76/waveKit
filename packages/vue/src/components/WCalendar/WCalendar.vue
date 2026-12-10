<script setup lang="ts">
/**
 * WCalendar — an inline month calendar (single date or range), the engine of WDatePicker.
 *
 *  - Locale-aware: first day of week, weekday/month names, numerals, RTL.
 *  - Fixed 6-week grid, so the height never jumps while paging months.
 *  - WAI-ARIA date grid: roving focus, ←/→/↑/↓, Home/End, PageUp/PageDown (Shift = year),
 *    Enter/Space select; each day is announced as a full date; today has `aria-current="date"`.
 *  - Touch: swipe the grid horizontally to change month; 48 px day targets on phones.
 *  - Range mode previews the range under the pointer/focus before the second pick.
 *  - The month slides in the direction of travel (fades only under reduced motion).
 *
 * Values are ISO `YYYY-MM-DD` strings: no time-zone surprises.
 */
import {
  calendarKeyTarget,
  clampDate,
  compareDates,
  firstDayOfWeek,
  formatDate,
  fromISODate,
  getDirection,
  isInRange,
  isSameDate,
  monthGrid,
  swipeIntent,
  toISODate,
  today as getToday,
  weekdayNames,
  type PlainDate,
  type Weekday,
} from '@wavekit/core'
import { computed, nextTick, ref, watch } from 'vue'

defineOptions({ name: 'WCalendar' })

type RangeValue = [string | null, string | null]
const model = defineModel<string | null | RangeValue>({ default: null })
const props = withDefaults(
  defineProps<{
    range?: boolean
    min?: string
    max?: string
    isDateDisabled?: (iso: string) => boolean
    locale?: string
    firstDayOfWeek?: Weekday
    /** Month shown when there is no value (ISO date inside it). */
    defaultMonth?: string
    labels?: { previousMonth?: string; nextMonth?: string; chooseYear?: string; chooseDay?: string }
  }>(),
  { range: false, min: undefined, max: undefined, isDateDisabled: undefined, locale: undefined, firstDayOfWeek: undefined, defaultMonth: undefined, labels: () => ({}) },
)
const emit = defineEmits<{ select: [value: string | RangeValue] }>()

const t = computed(() => ({
  previousMonth: props.labels.previousMonth ?? 'Previous month',
  nextMonth: props.labels.nextMonth ?? 'Next month',
  chooseYear: props.labels.chooseYear ?? 'Choose year',
  chooseDay: props.labels.chooseDay ?? 'Choose day',
}))
const root = ref<HTMLElement | null>(null)
const todayDate = getToday()
const minDate = computed(() => fromISODate(props.min))
const maxDate = computed(() => fromISODate(props.max))
const firstDay = computed<Weekday>(() => props.firstDayOfWeek ?? firstDayOfWeek(props.locale))

const selected = computed<[PlainDate | null, PlainDate | null]>(() => {
  const v = model.value
  if (Array.isArray(v)) return [fromISODate(v[0]), fromISODate(v[1])]
  return [fromISODate(v as string | null), null]
})
const initial = (): PlainDate => clampDate(selected.value[0] ?? fromISODate(props.defaultMonth) ?? todayDate, minDate.value, maxDate.value)
const focused = ref<PlainDate>(initial())
const view = ref({ year: focused.value.year, month: focused.value.month })
const mode = ref<'day' | 'year'>('day')
const slide = ref<'next' | 'prev'>('next')
const hovered = ref<PlainDate | null>(null)

watch(
  () => selected.value[0] && toISODate(selected.value[0]),
  () => {
    if (selected.value[0] && !props.range) setFocus(selected.value[0], false)
  },
)

const weeks = computed(() => monthGrid(view.value.year, view.value.month, firstDay.value))
const weekdays = computed(() => ({
  short: weekdayNames(props.locale, firstDay.value, 'narrow'),
  long: weekdayNames(props.locale, firstDay.value, 'long'),
}))
const title = computed(() => formatDate({ ...view.value, day: 1 }, props.locale, { month: 'long', year: 'numeric' }))
const fmtDay = (d: PlainDate) => formatDate(d, props.locale, { day: 'numeric' })
const fullLabel = (d: PlainDate) => formatDate(d, props.locale, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })

function isDisabled(d: PlainDate): boolean {
  if (minDate.value && compareDates(d, minDate.value) < 0) return true
  if (maxDate.value && compareDates(d, maxDate.value) > 0) return true
  return !!props.isDateDisabled?.(toISODate(d))
}
const canPrev = computed(() => !minDate.value || compareDates({ ...view.value, day: 1 }, { ...minDate.value, day: 1 }) > 0)
const canNext = computed(() => !maxDate.value || compareDates({ ...view.value, day: 1 }, { ...maxDate.value, day: 1 }) < 0)

function dayState(d: PlainDate) {
  const [a, b] = selected.value
  const end = props.range && a && !b ? hovered.value : b
  const isStart = isSameDate(d, a)
  const isEnd = props.range && isSameDate(d, end)
  return {
    selected: isStart || (props.range && isSameDate(d, b)),
    rangeStart: props.range && !!end && (compareDates(a!, end) <= 0 ? isStart : isEnd),
    rangeEnd: props.range && !!end && (compareDates(a!, end) <= 0 ? isEnd : isStart),
    inRange: props.range && isInRange(d, a, end),
    preview: props.range && !!a && !b && !!hovered.value,
  }
}

function setFocus(d: PlainDate, move = true) {
  const next = clampDate(d, minDate.value, maxDate.value)
  if (next.year !== view.value.year || next.month !== view.value.month) {
    slide.value = compareDates(next, { ...view.value, day: 1 }) > 0 ? 'next' : 'prev'
    view.value = { year: next.year, month: next.month }
  }
  focused.value = next
  if (move) void nextTick(() => focusActive())
}
function focusActive() {
  // While the months slide, the leaving grid is still in the DOM (and comes first): skip it, or
  // focus lands on a button that is about to be removed.
  root.value?.querySelector<HTMLElement>('.wk-calendar__grid:not([class*="leave-"]) .wk-calendar__day[tabindex="0"]')?.focus()
}
function shiftMonth(n: number) {
  const target = { year: view.value.year, month: view.value.month + n, day: 1 }
  const total = target.year * 12 + target.month - 1
  const d = { year: Math.floor(total / 12), month: (total % 12) + 1, day: Math.min(focused.value.day, 28) }
  slide.value = n > 0 ? 'next' : 'prev'
  view.value = { year: d.year, month: d.month }
  focused.value = clampDate(d, minDate.value, maxDate.value)
}

function select(d: PlainDate) {
  if (isDisabled(d)) return
  // Picking a day of the next / previous month re-renders the grid under the focused button:
  // keep focus on the picked day when it was in the calendar (not for a programmatic select).
  const hadFocus = typeof document !== 'undefined' && Boolean(root.value?.contains(document.activeElement))
  setFocus(d, hadFocus)
  const iso = toISODate(d)
  if (!props.range) {
    model.value = iso
    emit('select', iso)
    return
  }
  const [a, b] = selected.value
  let value: RangeValue
  if (!a || b) value = [iso, null]
  else value = compareDates(d, a) < 0 ? [iso, toISODate(a)] : [toISODate(a), iso]
  model.value = value
  hovered.value = null
  if (value[1]) emit('select', value)
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    select(focused.value)
    return
  }
  const target = calendarKeyTarget(e.key, focused.value, e.shiftKey, {
    firstDay: firstDay.value,
    rtl: getDirection(root.value) === 'rtl',
    min: minDate.value,
    max: maxDate.value,
  })
  if (!target) return
  e.preventDefault()
  setFocus(target)
  if (props.range) hovered.value = target
}

/* swipe to change month */
let swipe: { x: number; y: number; t: number; id: number } | null = null
function onPointerDown(e: PointerEvent) {
  if (e.pointerType !== 'mouse' && !swipe) swipe = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId }
}
function onPointerCancel(e: PointerEvent) {
  if (swipe?.id === e.pointerId) swipe = null
}
function onPointerUp(e: PointerEvent) {
  if (!swipe || swipe.id !== e.pointerId) return
  const dir = swipeIntent(e.clientX - swipe.x, e.clientY - swipe.y, e.timeStamp - swipe.t)
  swipe = null
  if (!dir) return
  const forward = (dir < 0) !== (getDirection(root.value) === 'rtl')
  if (forward ? canNext.value : canPrev.value) shiftMonth(forward ? 1 : -1)
}

/* year view */
const years = computed(() => {
  const from = minDate.value?.year ?? todayDate.year - 100
  const to = maxDate.value?.year ?? todayDate.year + 50
  return Array.from({ length: to - from + 1 }, (_, i) => from + i)
})
async function toggleYears() {
  mode.value = mode.value === 'day' ? 'year' : 'day'
  await nextTick()
  if (mode.value === 'year') {
    const btn = root.value?.querySelector<HTMLElement>('.wk-calendar__year--current')
    btn?.scrollIntoView?.({ block: 'center' })
    btn?.focus()
  } else focusActive()
}
async function pickYear(y: number) {
  setFocus({ ...focused.value, year: y }, false)
  mode.value = 'day'
  await nextTick()
  focusActive()
}
const yearLabel = (y: number) => formatDate({ year: y, month: 1, day: 1 }, props.locale, { year: 'numeric' })

defineExpose({ focus: focusActive, setFocus, shiftMonth })
</script>

<template>
  <div ref="root" class="wk-calendar">
    <div class="wk-calendar__header">
      <button
        type="button"
        class="wk-calendar__title"
        :aria-label="mode === 'day' ? `${title}, ${t.chooseYear}` : t.chooseDay"
        :aria-expanded="mode === 'year'"
        @click="toggleYears"
      >
        <span aria-live="polite">{{ title }}</span>
        <svg :class="['wk-calendar__caret', { 'wk-calendar__caret--open': mode === 'year' }]" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5Z" fill="currentColor" /></svg>
      </button>
      <span v-show="mode === 'day'" class="wk-calendar__nav">
        <button type="button" class="wk-calendar__arrow" :aria-label="t.previousMonth" :disabled="!canPrev" @click="shiftMonth(-1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4-4.6-4.6Z" fill="currentColor" /></svg>
        </button>
        <button type="button" class="wk-calendar__arrow" :aria-label="t.nextMonth" :disabled="!canNext" @click="shiftMonth(1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.6 16.6 10 18l6-6-6-6-1.4 1.4 4.6 4.6Z" fill="currentColor" /></svg>
        </button>
      </span>
    </div>

    <div v-if="mode === 'year'" class="wk-calendar__years">
      <button
        v-for="y in years"
        :key="y"
        type="button"
        :class="['wk-calendar__year', { 'wk-calendar__year--current': y === view.year, 'wk-calendar__year--today': y === todayDate.year }]"
        :aria-pressed="y === view.year"
        @click="pickYear(y)"
      >
        {{ yearLabel(y) }}
      </button>
    </div>

    <div v-else class="wk-calendar__viewport" @pointerdown="onPointerDown" @pointerup="onPointerUp" @pointercancel="onPointerCancel">
      <Transition :name="`wk-calendar-${slide}`">
        <table :key="`${view.year}-${view.month}`" role="grid" class="wk-calendar__grid" :aria-label="title" @keydown="onKeydown" @pointerleave="hovered = null">
          <thead>
            <tr>
              <th v-for="(w, i) in weekdays.short" :key="i" scope="col" class="wk-calendar__weekday">
                <abbr :title="weekdays.long[i]">{{ w }}</abbr>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(week, wi) in weeks" :key="wi">
              <td
                v-for="day in week"
                :key="`${day.month}-${day.day}`"
                role="gridcell"
                :aria-selected="dayState(day).selected"
                :class="[
                  'wk-calendar__cell',
                  {
                    'wk-calendar__cell--in-range': dayState(day).inRange,
                    'wk-calendar__cell--range-start': dayState(day).rangeStart,
                    'wk-calendar__cell--range-end': dayState(day).rangeEnd,
                    'wk-calendar__cell--preview': dayState(day).preview,
                  },
                ]"
              >
                <button
                  type="button"
                  :tabindex="isSameDate(day, focused) ? 0 : -1"
                  :class="[
                    'wk-calendar__day',
                    {
                      'wk-calendar__day--outside': day.outside,
                      'wk-calendar__day--today': isSameDate(day, todayDate),
                      'wk-calendar__day--selected': dayState(day).selected || dayState(day).rangeStart || dayState(day).rangeEnd,
                    },
                  ]"
                  :aria-label="fullLabel(day)"
                  :aria-current="isSameDate(day, todayDate) ? 'date' : undefined"
                  :aria-disabled="isDisabled(day) || undefined"
                  @click="select(day)"
                  @pointerenter="range && (hovered = day)"
                  @focus="focused = { year: day.year, month: day.month, day: day.day }"
                >
                  {{ fmtDay(day) }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </Transition>
    </div>
  </div>
</template>
