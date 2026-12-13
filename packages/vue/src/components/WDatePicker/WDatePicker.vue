<script setup lang="ts">
/**
 * WDatePicker — a date field you can **type into** (fastest for known dates such as a
 * birthday) with a calendar for browsing (best for "next Friday").
 *
 *  - Typing follows the locale's order (`MM/DD/YYYY`, `DD.MM.YYYY`…) and is parsed on blur
 *    or Enter; ISO input is always accepted. Invalid input keeps the text and explains the
 *    expected format instead of silently discarding it.
 *  - Desktop/tablet: the calendar opens in a popover and a click commits immediately.
 *  - Phones: it opens in a bottom sheet with Cancel / OK (a mis-tap is easy on small targets,
 *    so selection is staged until confirmed).
 *  - Alt+↓ opens the calendar from the field; Escape closes it. Closing gives focus back to what opened
 *    it: the field after Alt+↓, the calendar button after pressing it (the field when unknown).
 *  - The form value (`name`) is the ISO date, independent of the display format.
 *  - `glass` (or the site-wide setting) makes the field Liquid Glass, like WTextField's; the
 *    calendar / clock surface stays opaque (dense, content-like UI is never glass).
 */
import { datePlaceholder, formatDate, fromISODate, parseDate, toISODate, type Weekday } from '@wavekit/core'
import { computed, nextTick, ref, watch } from 'vue'
import { focusLeaves } from '../../utils/focus.ts'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'
import WCalendar from '../WCalendar/WCalendar.vue'
import WDialog from '../WDialog/WDialog.vue'
import WPopover from '../WPopover/WPopover.vue'
import WTextField from '../WTextField/WTextField.vue'
import type { FieldSize, FieldVariant } from '../../utils/field.ts'
import type { GlassPreference } from '../../context.ts'

// Attributes (aria-*, data-*, listeners) go to the text field (→ its <input>); class/style to the wrapper.
defineOptions({ name: 'WDatePicker', inheritAttrs: false })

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
    min?: string
    max?: string
    isDateDisabled?: (iso: string) => boolean
    locale?: string
    firstDayOfWeek?: Weekday
    disabled?: boolean
    readonly?: boolean
    required?: boolean
    name?: string
    sheet?: 'auto' | 'always' | 'never'
    labels?: { open?: string; invalid?: (example: string) => string; unavailable?: string; cancel?: string; ok?: string }
  }>(),
  {
    label: undefined, helper: undefined, error: undefined, variant: 'filled', glass: undefined, size: 'md', min: undefined, max: undefined, isDateDisabled: undefined,
    locale: undefined, firstDayOfWeek: undefined, disabled: false, readonly: false, required: false, name: undefined, sheet: 'auto', labels: () => ({}),
  },
)
const emit = defineEmits<{ change: [value: string | null]; blur: [e: FocusEvent] }>()

const t = computed(() => ({
  open: props.labels.open ?? 'Choose date',
  invalid: props.labels.invalid ?? ((ex: string) => `Enter a date like ${ex}`),
  unavailable: props.labels.unavailable ?? 'This date is not available',
  cancel: props.labels.cancel ?? 'Cancel',
  ok: props.labels.ok ?? 'OK',
}))
const sizeClass = useWindowSizeClass()
const asSheet = computed(() => props.sheet === 'always' || (props.sheet === 'auto' && sizeClass.value === 'compact'))
const placeholder = computed(() => datePlaceholder(props.locale))
const display = (iso: string | null) => {
  const d = fromISODate(iso)
  return d ? formatDate(d, props.locale, { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/[\u200e\u200f]/g, '') : ''
}
const text = ref(display(model.value))
const parseError = ref<string | null>(null)
watch(model, (v) => {
  text.value = display(v)
  parseError.value = null
})

const wrap = ref<HTMLElement | null>(null)
const calendar = ref<InstanceType<typeof WCalendar> | null>(null)
const open = ref(false)
const staged = ref<string | null>(null)
const input = () => wrap.value?.querySelector('input')

function isAllowed(iso: string) {
  if (props.min && iso < props.min) return false
  if (props.max && iso > props.max) return false
  return !props.isDateDisabled?.(iso)
}
function set(v: string | null) {
  if (v === model.value) return
  model.value = v
  emit('change', v)
}
function commitText() {
  const raw = text.value.trim()
  if (!raw) {
    parseError.value = null
    set(null)
    return
  }
  const d = parseDate(raw, props.locale)
  if (!d) {
    parseError.value = t.value.invalid(placeholder.value)
    return
  }
  const iso = toISODate(d)
  if (!isAllowed(iso)) {
    parseError.value = t.value.unavailable
    return
  }
  parseError.value = null
  set(iso)
  text.value = display(iso)
}
function onKeydown(e: KeyboardEvent) {
  if (e.target !== input()) return
  if (e.key === 'Enter') commitText()
  else if (e.key === 'ArrowDown' && e.altKey) {
    e.preventDefault()
    show()
  }
}
/** What had focus inside the field when the panel opened. */
let opener: HTMLElement | null = null
function restoreFocus() {
  ;(opener?.isConnected ? opener : input())?.focus()
}
function show() {
  if (props.disabled || props.readonly) return
  commitText()
  // Focus goes back where the panel was opened from: the field after Alt+↓, the toggle after pressing
  // it (Safari does not focus a clicked button: then the field).
  const a = document.activeElement
  opener = a instanceof HTMLElement && a !== document.body && wrap.value?.contains(a) ? a : null
  staged.value = model.value
  open.value = true
  if (asSheet.value) void nextTick(() => setTimeout(() => calendar.value?.focus(), 0))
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
function onSelect(v: unknown) {
  if (asSheet.value) return // staged until OK
  set(v as string)
  void close()
}
function confirm() {
  set(staged.value)
  void close()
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
  <div ref="wrap" :class="['wk-date-picker', $attrs.class]" :style="($attrs.style as any)" @keydown="onKeydown" @focusout="onFocusout">
    <WTextField
      v-bind="{ ...$attrs, class: undefined, style: undefined }"
      v-model="text"
      :label="label"
      :helper="helper"
      :error="shownError"
      :variant="variant"
      :glass="glass"
      :size="size"
      :placeholder="placeholder"
      :disabled="disabled"
      :readonly="readonly"
      :required="required"
      autocomplete="off"
      @blur="onInputBlur"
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
    <input v-if="name" type="hidden" :name="name" :value="model ?? ''" />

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
      @close="(reason: string) => reason === 'esc' && restoreFocus()"
    >
      <WCalendar
        ref="calendar"
        :model-value="model"
        :min="min"
        :max="max"
        :is-date-disabled="isDateDisabled"
        :locale="locale"
        :first-day-of-week="firstDayOfWeek"
        @select="onSelect"
      />
    </WPopover>
    <WDialog v-else :open="open" sheet="always" :title="label ?? t.open" hide-close @update:open="(v: boolean) => !v && close()">
      <WCalendar
        ref="calendar"
        :model-value="staged"
        :min="min"
        :max="max"
        :is-date-disabled="isDateDisabled"
        :locale="locale"
        :first-day-of-week="firstDayOfWeek"
        class="wk-date-picker__sheet-calendar"
        @update:model-value="(v: unknown) => (staged = typeof v === 'string' ? v : null)"
      />
      <template #actions>
        <button type="button" class="wk-date-picker__action" @click="close()">{{ t.cancel }}</button>
        <button type="button" class="wk-date-picker__action" @click="confirm">{{ t.ok }}</button>
      </template>
    </WDialog>
  </div>
</template>
