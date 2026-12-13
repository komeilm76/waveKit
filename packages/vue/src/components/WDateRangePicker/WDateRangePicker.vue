<script setup lang="ts">
/**
 * WDateRangePicker — M3 date range input: two typeable fields (start, end) plus a range calendar.
 *
 *  - Type either date in the locale's order (ISO always works); parsed on blur or Enter. Invalid,
 *    unavailable or reversed dates keep the text and explain the problem on that field.
 *  - The calendar (Alt+↓ from either field, or the toggle) picks start then end, previewing the
 *    range under the pointer / focus. Desktop: a popover that commits once both ends are picked.
 *    Phones: a bottom sheet with Cancel / OK (selection staged until confirmed).
 *  - The two fields form a labelled `group`. Form values: `start-name` / `end-name` (ISO dates).
 *  - `glass` (or the site-wide setting) makes both fields Liquid Glass, like WTextField's; the
 *    calendar / clock surface stays opaque (dense, content-like UI is never glass).
 */
import { datePlaceholder, formatDate, fromISODate, parseDate, toISODate, type Weekday } from '@wavekit/core'
import { computed, nextTick, ref, useId, watch } from 'vue'
import { useGlass } from '../../composables/useGlass.ts'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'
import { focusLeaves } from '../../utils/focus.ts'
import WCalendar from '../WCalendar/WCalendar.vue'
import WDialog from '../WDialog/WDialog.vue'
import WPopover from '../WPopover/WPopover.vue'
import WTextField from '../WTextField/WTextField.vue'
import type { FieldSize, FieldVariant } from '../../utils/field.ts'
import type { GlassPreference } from '../../context.ts'

export type DateRange = [string | null, string | null]

// Attributes fall through to the root group (id, aria-describedby, data-*; a user aria-label wins).
defineOptions({ name: 'WDateRangePicker' })

const model = defineModel<DateRange>({ default: () => [null, null] })
const props = withDefaults(
  defineProps<{
    /** Group label (visible above the two fields). */
    label?: string
    helper?: string
    error?: string | boolean
    /** `filled` (default), `outlined`, or `underlined` (a bottom line only: dense forms, inline editing). */
    variant?: FieldVariant
    /** Liquid Glass field (`true` adaptive, `'dark'`); `false` opts out of the site-wide setting. The calendar / clock stays opaque. */
    glass?: GlassPreference
    /** Height: `xs` 40 · `sm` 48 · `md` 56 (default) · `lg` 64 · `xl` 72 px. */
    size?: FieldSize
    min?: string
    max?: string
    isDateDisabled?: (iso: string) => boolean
    locale?: string
    firstDayOfWeek?: Weekday
    disabled?: boolean
    readonly?: boolean
    required?: boolean
    startName?: string
    endName?: string
    sheet?: 'auto' | 'always' | 'never'
    labels?: {
      start?: string
      end?: string
      open?: string
      invalid?: (example: string) => string
      unavailable?: string
      order?: string
      cancel?: string
      ok?: string
    }
  }>(),
  {
    label: undefined,
    helper: undefined,
    error: undefined,
    variant: 'filled', glass: undefined,
    size: 'md',
    min: undefined,
    max: undefined,
    isDateDisabled: undefined,
    locale: undefined,
    firstDayOfWeek: undefined,
    disabled: false,
    readonly: false,
    required: false,
    startName: undefined,
    endName: undefined,
    sheet: 'auto',
    labels: () => ({}),
  },
)
/** `blur` fires once focus leaves both fields (not when it moves between them or into the calendar). */
const emit = defineEmits<{ change: [value: DateRange]; blur: [e: FocusEvent] }>()

const t = computed(() => ({
  start: props.labels.start ?? 'Start date',
  end: props.labels.end ?? 'End date',
  open: props.labels.open ?? 'Choose dates',
  invalid: props.labels.invalid ?? ((ex: string) => `Enter a date like ${ex}`),
  unavailable: props.labels.unavailable ?? 'This date is not available',
  order: props.labels.order ?? 'The end date must not be before the start date',
  cancel: props.labels.cancel ?? 'Cancel',
  ok: props.labels.ok ?? 'OK',
}))
const labelId = `wk-date-range-${useId()}`
/** The fields resolve the same tint; the group's label and message follow it (they sit over the backdrop too). */
const glassTint = useGlass(() => props.glass)
const sizeClass = useWindowSizeClass()
const asSheet = computed(() => props.sheet === 'always' || (props.sheet === 'auto' && sizeClass.value === 'compact'))
const placeholder = computed(() => datePlaceholder(props.locale))
const display = (iso: string | null) => {
  const d = fromISODate(iso)
  return d ? formatDate(d, props.locale, { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/[\u200e\u200f]/g, '') : ''
}

const startText = ref(display(model.value[0]))
const endText = ref(display(model.value[1]))
const errors = ref<[string | null, string | null]>([null, null])
watch(model, (v) => {
  startText.value = display(v[0])
  endText.value = display(v[1])
  errors.value = [null, null]
})

const wrap = ref<HTMLElement | null>(null)
const calendar = ref<InstanceType<typeof WCalendar> | null>(null)
const open = ref(false)
const staged = ref<DateRange>([null, null])
const inputs = () => [...(wrap.value?.querySelectorAll<HTMLInputElement>('.wk-field input') ?? [])]

function isAllowed(iso: string) {
  if (props.min && iso < props.min) return false
  if (props.max && iso > props.max) return false
  return !props.isDateDisabled?.(iso)
}
function set(v: DateRange) {
  if (v[0] === model.value[0] && v[1] === model.value[1]) return
  model.value = v
  emit('change', v)
}

/** Parses one field; returns the ISO date, null for empty, or undefined when invalid (error shown). */
function parseField(i: 0 | 1): string | null | undefined {
  const raw = (i === 0 ? startText.value : endText.value).trim()
  if (!raw) return null
  const d = parseDate(raw, props.locale)
  if (!d) {
    errors.value[i] = t.value.invalid(placeholder.value)
    return undefined
  }
  const iso = toISODate(d)
  if (!isAllowed(iso)) {
    errors.value[i] = t.value.unavailable
    return undefined
  }
  return iso
}
function commit(i: 0 | 1) {
  const iso = parseField(i)
  if (iso === undefined) return
  errors.value[i] = null
  const next: DateRange = i === 0 ? [iso, model.value[1]] : [model.value[0], iso]
  if (next[0] && next[1] && next[1] < next[0]) {
    errors.value[1] = t.value.order
    return
  }
  const other = (1 - i) as 0 | 1
  if (errors.value[other] === t.value.order) errors.value[other] = null
  set(next)
  if (i === 0) startText.value = display(iso)
  else endText.value = display(iso)
}

function onKeydown(e: KeyboardEvent) {
  const i = inputs().indexOf(e.target as HTMLInputElement)
  if (i < 0) return
  if (e.key === 'Enter') commit(i as 0 | 1)
  else if (e.key === 'ArrowDown' && e.altKey) {
    e.preventDefault()
    show()
  }
}
function show() {
  if (props.disabled || props.readonly) return
  commit(0)
  commit(1)
  staged.value = [...model.value]
  open.value = true
  if (asSheet.value) void nextTick(() => setTimeout(() => calendar.value?.focus(), 0))
}
async function close(returnFocus = true) {
  open.value = false
  if (returnFocus) {
    await nextTick()
    inputs()[staged.value[0] && !staged.value[1] ? 1 : 0]?.focus()
  } else {
    // Dismissed by an outside click: focus left from the teleported calendar, so the root's
    // focusout never saw it. Report the field's blur here (once), for form `touched` state.
    await nextTick()
    const active = document.activeElement
    if (!wrap.value?.contains(active)) emit('blur', new FocusEvent('blur'))
  }
}
function onStage(v: unknown) {
  staged.value = Array.isArray(v) ? [v[0] ?? null, v[1] ?? null] : [null, null]
}
/** Popover: a complete range commits and closes. */
function onSelect(v: unknown) {
  if (asSheet.value || !Array.isArray(v)) return
  set([v[0] ?? null, v[1] ?? null])
  void close()
}
function confirm() {
  set([...staged.value])
  void close()
}

const groupError = computed(() => (typeof props.error === 'string' ? props.error : undefined))

defineExpose({ focus: () => inputs()[0]?.focus(), open: show, close: () => close() })
</script>

<template>
  <div
    ref="wrap"
    :class="['wk-date-picker', 'wk-date-range-picker', { 'wk-date-range-picker--glass': !!glassTint, 'wk-date-range-picker--glass-dark': glassTint === 'dark' }]"
    role="group"
    :aria-labelledby="label ? labelId : undefined"
    :aria-label="label ? undefined : t.open"
    @keydown="onKeydown"
    @focusout="(e: FocusEvent) => !open && focusLeaves(e, wrap) && emit('blur', e)"
  >
    <span v-if="label" :id="labelId" class="wk-date-range-picker__label">{{ label }}</span>
    <WTextField
      v-model="startText"
      :label="t.start"
      :error="errors[0] || (error ? true : undefined)"
      :variant="variant"
      :glass="glass"
      :size="size"
      :placeholder="placeholder"
      :disabled="disabled"
      :readonly="readonly"
      :required="required"
      autocomplete="off"
      :aria-describedby="groupError || helper ? `${labelId}-support` : undefined"
      @blur="commit(0)"
    />
    <WTextField
      v-model="endText"
      :label="t.end"
      :error="errors[1] || (error ? true : undefined)"
      :variant="variant"
      :glass="glass"
      :size="size"
      :placeholder="placeholder"
      :disabled="disabled"
      :readonly="readonly"
      :required="required"
      autocomplete="off"
      :aria-describedby="groupError || helper ? `${labelId}-support` : undefined"
      @blur="commit(1)"
    >
      <template #trailing>
        <button
          type="button"
          class="wk-date-picker__toggle"
          :aria-label="t.open"
          aria-haspopup="dialog"
          :aria-expanded="open"
          :disabled="disabled || readonly"
          @click="open ? close() : show()"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 22q-.82 0-1.41-.59T3 20V6q0-.82.59-1.41T5 4h1V2h2v2h8V2h2v2h1q.82 0 1.41.59T21 6v14q0 .82-.59 1.41T19 22Zm0-2h14V10H5Zm0-12h14V6H5Zm0 0V6Z" fill="currentColor" />
          </svg>
        </button>
      </template>
    </WTextField>
    <p v-if="groupError || helper" :id="`${labelId}-support`" class="wk-date-range-picker__supporting" :class="{ 'wk-date-range-picker__supporting--error': groupError }"><span class="wk-date-range-picker__supporting-text">{{ groupError ?? helper }}</span></p>
    <input v-if="startName" type="hidden" :name="startName" :value="model[0] ?? ''" />
    <input v-if="endName" type="hidden" :name="endName" :value="model[1] ?? ''" />

    <WPopover
      v-if="!asSheet"
      :open="open"
      :anchor="wrap"
      placement="bottom-start"
      :label="label ?? t.open"
      :auto-focus="false"
      surface-class="wk-date-picker__popover"
      :glass="false"
      @update:open="(v: boolean) => !v && close(false)"
      @opened="calendar?.focus()"
      @close="(reason: string) => reason === 'esc' && inputs()[0]?.focus()"
    >
      <WCalendar
        ref="calendar"
        range
        :model-value="staged"
        :min="min"
        :max="max"
        :is-date-disabled="isDateDisabled"
        :locale="locale"
        :first-day-of-week="firstDayOfWeek"
        @update:model-value="onStage"
        @select="onSelect"
      />
    </WPopover>
    <WDialog v-else :open="open" sheet="always" :title="label ?? t.open" hide-close @update:open="(v: boolean) => !v && close()">
      <WCalendar
        ref="calendar"
        range
        :model-value="staged"
        :min="min"
        :max="max"
        :is-date-disabled="isDateDisabled"
        :locale="locale"
        :first-day-of-week="firstDayOfWeek"
        class="wk-date-picker__sheet-calendar"
        @update:model-value="onStage"
      />
      <template #actions>
        <button type="button" class="wk-date-picker__action" @click="close()">{{ t.cancel }}</button>
        <button type="button" class="wk-date-picker__action" :disabled="!staged[0]" @click="confirm">{{ t.ok }}</button>
      </template>
    </WDialog>
  </div>
</template>
