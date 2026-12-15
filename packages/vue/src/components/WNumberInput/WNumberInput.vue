<script setup lang="ts">
/**
 * WNumberInput — a number field with − / + buttons, built on the WTextField look.
 *
 * Avoids the problems of `<input type="number">`: a mouse wheel over it doesn't change the value,
 * no "e" or other invalid input, and a localised decimal comma (`1,5`) is accepted. It still behaves
 * like a spinbutton:
 *  - `role="spinbutton"` with `aria-valuenow/min/max`; ↑/↓ step, PageUp/PageDown step ×10,
 *    Home/End jump to `min`/`max`.
 *  - Typing is free (`-`, `1.` are allowed mid-edit). The value is parsed, clamped to `min`/`max`
 *    and rounded to `precision` (default: the decimals of `step`) on blur or Enter. Text that is
 *    not a number (`1-2`) is put back to the current value instead of clearing it.
 *  - Reads what people type in any locale (`parseNumberText`): `1,5`, `1.234,5`, `1,234.5`,
 *    Persian / Arabic-Indic digits and separators (`۱۲٫۵`).
 *  - The buttons repeat while held (after 400 ms), are disabled at the limits, and are 48 px touch
 *    targets. They're skipped by Tab: the arrow keys do the same.
 *  - `controls`: `split` (− before, + after, default), `end` (both after) or `none`.
 *  - v-model is a number, or `null` when empty. Field conventions: `label`, `helper`, `error`,
 *    `disabled`, `readonly`, `required`, `name`, `prefix`/`suffix`.
 */
import { parseNumberText } from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, ref, useAttrs, useId, watch } from 'vue'
import { joinIds } from '../../utils/ids.ts'
import { useFieldGlass, type FieldSize, type FieldVariant } from '../../utils/field.ts'
import { densityAttrs, type Density } from '../../utils/density.ts'
import type { GlassPreference } from '../../context.ts'
import WGlass from '../WGlass/WGlass.vue'

defineOptions({ name: 'WNumberInput', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    /** `filled` (default), `outlined`, or `underlined` (a bottom line only: dense forms, inline editing). */
    variant?: FieldVariant
    /** Liquid Glass container (`true` adaptive, `'dark'`); `false` opts out of the site-wide setting. Replaces the variant's container. */
    glass?: GlassPreference
    /** Height: `xs` 40 · `sm` 48 · `md` 56 (default) · `lg` 64 · `xl` 72 px. */
    size?: FieldSize
    /** How much vertical bulk the field keeps: `default` (roomiest), `comfortable`, `compact` (densest). Unset inherits the nearest `[data-density]`. */
    density?: Density
    min?: number
    max?: number
    step?: number
    /** Decimals kept. Default: the decimals of `step`. */
    precision?: number
    controls?: 'split' | 'end' | 'none'
    helper?: string
    error?: string | boolean
    disabled?: boolean
    readonly?: boolean
    required?: boolean
    placeholder?: string
    prefix?: string
    suffix?: string
    id?: string
    name?: string
    decrementLabel?: string
    incrementLabel?: string
  }>(),
  {
    label: undefined,
    variant: 'filled',
    glass: undefined,
    size: 'md',
    min: undefined,
    max: undefined,
    step: 1,
    precision: undefined,
    controls: 'split',
    helper: undefined,
    error: undefined,
    placeholder: undefined,
    prefix: undefined,
    suffix: undefined,
    id: undefined,
    name: undefined,
    decrementLabel: 'Decrease',
    incrementLabel: 'Increase',
  },
)
const model = defineModel<number | null>({ default: null })
const emit = defineEmits<{ focus: [e: FocusEvent]; blur: [e: FocusEvent] }>()

const attrs = useAttrs()
const autoId = useId()
const inputId = computed(() => props.id ?? `wk-number-${autoId}`)
const supportId = computed(() => `${inputId.value}-support`)
const control = ref<HTMLInputElement | null>(null)
const focused = ref(false)
const hasError = computed(() => Boolean(props.error))
const fieldGlass = useFieldGlass(
  () => props.glass,
  () => props.variant,
  () => props.size,
  () => ({ error: hasError.value, focused: focused.value, locked: props.disabled || props.readonly }),
)
const supportText = computed(() => (typeof props.error === 'string' ? props.error : '') || props.helper || '')
const rootAttrs = computed(() => ({ ...densityAttrs(props.density), class: attrs.class, style: attrs.style }))
const inputAttrs = computed(() => {
  const { class: _c, style: _s, 'aria-describedby': _d, ...rest } = attrs
  return rest
})

const decimals = computed(() => props.precision ?? (String(props.step).split('.')[1]?.length ?? 0))
/** Renders the model as text. Tolerates a string `modelValue` (attribute / SSR-serialised props):
 * plain `v.toFixed` would crash the watch on every render. */
const format = (v: number | string | null) => {
  const n = typeof v === 'number' ? v : v == null || v === '' ? null : Number(v)
  return n == null || Number.isNaN(n) ? '' : n.toFixed(decimals.value)
}
const text = ref(format(model.value))
watch(model, (v) => {
  // Keep the user's in-progress text when it already means this value ("1." while typing 1.5).
  if (parse(text.value) !== v) text.value = format(v)
})

const parse = (s: string): number | null => parseNumberText(s, decimals.value === 0)
function normalise(n: number): number {
  let v = n
  if (props.min !== undefined) v = Math.max(props.min, v)
  if (props.max !== undefined) v = Math.min(props.max, v)
  return Number(v.toFixed(decimals.value))
}
const atMin = computed(() => props.min !== undefined && model.value != null && model.value <= props.min)
const atMax = computed(() => props.max !== undefined && model.value != null && model.value >= props.max)
const editable = computed(() => !props.disabled && !props.readonly)

function commit() {
  const n = parse(text.value)
  // Text that isn't a number keeps the value (only clearing the field empties it).
  if (n == null && text.value.trim() !== '' && !/^[-\u2212.,\u066b]$/.test(text.value.trim())) {
    text.value = format(model.value)
    return
  }
  const v = n == null ? null : normalise(n)
  if (v !== model.value) model.value = v
  text.value = format(v)
}
function stepBy(k: number) {
  if (!editable.value) return
  const base = model.value ?? parse(text.value) ?? (k > 0 ? (props.min ?? 0) - props.step : (props.max ?? 0) + props.step)
  const v = normalise(base + k * props.step)
  model.value = v
  text.value = format(v)
}
function onInput(e: Event) {
  const raw = (e.target as HTMLInputElement).value
  // Allow only characters that can be part of a number (any script's digits and separators).
  const allowed = raw.replace(/[^\d\u0660-\u0669\u06f0-\u06f9\uff10-\uff19.,\u066b\u066c\uff0c\uff0e'\-\u2212\uff0d\s]/g, '')
  // An input method is composing (Japanese romaji on the way to full-width digits): rewriting the
  // value now would break the composition, so `compositionend` cleans it. Composed text that is
  // already a number (an Android text keyboard composes every word) still updates the value live.
  if ((e as InputEvent).isComposing && allowed !== raw) return
  if (allowed !== raw) (e.target as HTMLInputElement).value = allowed
  text.value = allowed
  const n = parse(allowed)
  // Live updates only for values that are already valid (clamping mid-typing would fight the user).
  if (n != null && (props.min === undefined || n >= props.min) && (props.max === undefined || n <= props.max)) model.value = Number(n.toFixed(decimals.value))
  else if (n == null && allowed.trim() === '') model.value = null
}
function onKeydown(e: KeyboardEvent) {
  if (e.isComposing) return // Enter / arrows belong to the input method while it composes
  const keys: Record<string, () => void> = {
    ArrowUp: () => stepBy(1),
    ArrowDown: () => stepBy(-1),
    PageUp: () => stepBy(10),
    PageDown: () => stepBy(-10),
    Home: () => jump(props.min),
    End: () => jump(props.max),
    Enter: commit,
  }
  const run = keys[e.key]
  // Without a bound, Home / End keep moving the caret.
  if (!run || (e.key === 'Home' && props.min === undefined) || (e.key === 'End' && props.max === undefined)) return
  if (e.key !== 'Enter' || text.value !== format(model.value)) e.preventDefault()
  run()
}

function jump(v: number | undefined) {
  if (v === undefined || !editable.value) return
  model.value = v
  text.value = format(v)
}

/* Press-and-hold repeat on the buttons. */
let delay: ReturnType<typeof setTimeout> | null = null
let repeat: ReturnType<typeof setInterval> | null = null
/** Anything that ends a press, wherever it happens (also leaving the window mid-press). */
const RELEASE = ['pointerup', 'pointercancel', 'blur'] as const
function stopRepeat() {
  if (delay) clearTimeout(delay)
  if (repeat) clearInterval(repeat)
  delay = repeat = null
  if (typeof window !== 'undefined') for (const t of RELEASE) window.removeEventListener(t, stopRepeat)
}
function startRepeat(e: PointerEvent, k: number) {
  if (e.button > 0 || !editable.value) return
  e.preventDefault() // keep focus (and the keyboard) where it is
  stepBy(k)
  stopRepeat()
  // The button turns `disabled` at the limit and may then get no pointerup: listen on the window,
  // and stop as soon as the limit is reached (a stray interval would undo later edits).
  for (const t of RELEASE) window.addEventListener(t, stopRepeat)
  delay = setTimeout(
    () =>
      (repeat = setInterval(() => {
        if (k > 0 ? atMax.value : atMin.value) return stopRepeat()
        stepBy(k)
      }, 60)),
    400,
  )
}
function onButtonClick(e: MouseEvent, k: number) {
  // Keyboard / assistive-tech activation (pointer presses were handled on pointerdown).
  if (e.detail !== 0) return
  const button = e.currentTarget as HTMLButtonElement
  stepBy(k)
  // At the limit the button turns disabled under the focus, which would drop it to <body>.
  void nextTick(() => button.disabled && document.activeElement !== control.value && control.value?.focus())
}
onBeforeUnmount(stopRepeat)

function onFocus(e: FocusEvent) {
  focused.value = true
  emit('focus', e)
}
function onBlur(e: FocusEvent) {
  focused.value = false
  commit()
  emit('blur', e)
}
defineExpose({ focus: () => control.value?.focus(), blur: () => control.value?.blur(), stepUp: () => stepBy(1), stepDown: () => stepBy(-1), el: control })
</script>

<template>
  <div
    v-bind="rootAttrs"
    :class="[
      'wk-field',
      ...fieldGlass.classes.value,
      { [`wk-field--${size}`]: size !== 'md' },
      'wk-number-input',
      `wk-number-input--${controls}`,
      {
        'wk-field--focused': focused,
        'wk-field--floated': focused || text !== '' || !!placeholder || !!prefix,
        'wk-field--error': hasError,
        'wk-field--disabled': disabled,
        'wk-field--readonly': readonly && !disabled,
        'wk-field--has-label': !!label,
      },
    ]"
  >
    <div v-on="fieldGlass.pointer" class="wk-field__container" @click="control?.focus()">
      <WGlass v-if="fieldGlass.tint.value" v-bind="fieldGlass.layer.value" />
      <button
        v-if="controls === 'split'"
        type="button"
        class="wk-field__action wk-number-input__button"
        tabindex="-1"
        :aria-label="decrementLabel"
        :aria-controls="inputId"
        :disabled="disabled || readonly || atMin"
        @pointerdown="startRepeat($event, -1)"
        @pointerup="stopRepeat"
        @pointerleave="stopRepeat"
        @pointercancel="stopRepeat"
        @click.stop="onButtonClick($event, -1)"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 13v-2h14v2Z" /></svg>
      </button>
      <div class="wk-field__body">
        <label v-if="label" class="wk-field__label" :for="inputId">
          {{ label }}<span v-if="required" class="wk-field__required" aria-hidden="true">*</span>
        </label>
        <div class="wk-field__row">
          <span v-if="prefix" class="wk-field__affix" aria-hidden="true">{{ prefix }}</span>
          <input
            :id="inputId"
            ref="control"
            v-bind="inputAttrs"
            class="wk-field__input"
            type="text"
            role="spinbutton"
            :inputmode="decimals > 0 ? 'decimal' : props.min !== undefined && props.min >= 0 ? 'numeric' : 'text'"
            autocomplete="off"
            :value="text"
            :placeholder="placeholder"
            :disabled="disabled"
            :readonly="readonly"
            :required="required"
            :name="name"
            :aria-valuenow="model ?? undefined"
            :aria-valuetext="(prefix || suffix) && text !== '' ? `${prefix ?? ''}${text}${suffix ? ' ' + suffix : ''}` : undefined"
            :aria-valuemin="min"
            :aria-valuemax="max"
            :aria-invalid="hasError ? 'true' : undefined"
            :aria-describedby="joinIds($attrs['aria-describedby'], supportText ? supportId : undefined)"
            @input="onInput"
            @compositionend="onInput"
            @keydown="onKeydown"
            @focus="onFocus"
            @blur="onBlur"
          />
          <span v-if="suffix" class="wk-field__affix" aria-hidden="true">{{ suffix }}</span>
        </div>
      </div>
      <button
        v-if="controls === 'end'"
        type="button"
        class="wk-field__action wk-number-input__button"
        tabindex="-1"
        :aria-label="decrementLabel"
        :aria-controls="inputId"
        :disabled="disabled || readonly || atMin"
        @pointerdown="startRepeat($event, -1)"
        @pointerup="stopRepeat"
        @pointerleave="stopRepeat"
        @pointercancel="stopRepeat"
        @click.stop="onButtonClick($event, -1)"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 13v-2h14v2Z" /></svg>
      </button>
      <button
        v-if="controls !== 'none'"
        type="button"
        class="wk-field__action wk-number-input__button"
        tabindex="-1"
        :aria-label="incrementLabel"
        :aria-controls="inputId"
        :disabled="disabled || readonly || atMax"
        @pointerdown="startRepeat($event, 1)"
        @pointerup="stopRepeat"
        @pointerleave="stopRepeat"
        @pointercancel="stopRepeat"
        @click.stop="onButtonClick($event, 1)"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M11 19v-6H5v-2h6V5h2v6h6v2h-6v6Z" /></svg>
      </button>
      <fieldset v-if="fieldGlass.outlined.value" class="wk-field__outline" aria-hidden="true">
        <legend class="wk-field__notch"><span v-if="label">{{ label }}{{ required ? ' *' : '' }}</span></legend>
      </fieldset>
    </div>
    <!-- Always rendered so the live region exists before the first error (see WTextField). -->
    <div :id="supportId" :class="['wk-field__support', { 'wk-field__support--empty': !supportText }]">
      <span class="wk-field__support-text" aria-live="polite">{{ supportText }}</span>
    </div>
  </div>
</template>
