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
 *    and rounded to `precision` (default: the decimals of `step`) on blur or Enter.
 *  - The buttons repeat while held (after 400 ms), are disabled at the limits, and are 48 px touch
 *    targets. They're skipped by Tab: the arrow keys do the same.
 *  - `controls`: `split` (− before, + after, default), `end` (both after) or `none`.
 *  - v-model is a number, or `null` when empty. Field conventions: `label`, `helper`, `error`,
 *    `disabled`, `readonly`, `required`, `name`, `prefix`/`suffix`.
 */
import { computed, onBeforeUnmount, ref, useAttrs, useId, watch } from 'vue'
import { joinIds } from '../../utils/ids.ts'

defineOptions({ name: 'WNumberInput', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    variant?: 'filled' | 'outlined'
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
const supportText = computed(() => (typeof props.error === 'string' ? props.error : '') || props.helper || '')
const rootAttrs = computed(() => ({ class: attrs.class, style: attrs.style }))
const inputAttrs = computed(() => {
  const { class: _c, style: _s, 'aria-describedby': _d, ...rest } = attrs
  return rest
})

const decimals = computed(() => props.precision ?? (String(props.step).split('.')[1]?.length ?? 0))
const format = (v: number | null) => (v == null || Number.isNaN(v) ? '' : v.toFixed(decimals.value))
const text = ref(format(model.value))
watch(model, (v) => {
  // Keep the user's in-progress text when it already means this value ("1." while typing 1.5).
  if (parse(text.value) !== v) text.value = format(v)
})

function parse(s: string): number | null {
  const t = s.trim().replace(/\s/g, '').replace(',', '.')
  if (t === '' || t === '-' || t === '.' || t === '-.') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}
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
  // Allow only characters that can be part of a number.
  const allowed = raw.replace(/[^\d.,\-\s]/g, '')
  if (allowed !== raw) (e.target as HTMLInputElement).value = allowed
  text.value = allowed
  const n = parse(allowed)
  // Live updates only for values that are already valid (clamping mid-typing would fight the user).
  if (n != null && (props.min === undefined || n >= props.min) && (props.max === undefined || n <= props.max)) model.value = Number(n.toFixed(decimals.value))
  else if (n == null && allowed.trim() === '') model.value = null
}
function onKeydown(e: KeyboardEvent) {
  const keys: Record<string, () => void> = {
    ArrowUp: () => stepBy(1),
    ArrowDown: () => stepBy(-1),
    PageUp: () => stepBy(10),
    PageDown: () => stepBy(-10),
    Home: () => props.min !== undefined && editable.value && ((model.value = props.min), (text.value = format(props.min))),
    End: () => props.max !== undefined && editable.value && ((model.value = props.max), (text.value = format(props.max))),
    Enter: commit,
  }
  const run = keys[e.key]
  if (!run) return
  if (e.key !== 'Enter' || text.value !== format(model.value)) e.preventDefault()
  run()
}

/* Press-and-hold repeat on the buttons. */
let delay: ReturnType<typeof setTimeout> | null = null
let repeat: ReturnType<typeof setInterval> | null = null
function stopRepeat() {
  if (delay) clearTimeout(delay)
  if (repeat) clearInterval(repeat)
  delay = repeat = null
}
function startRepeat(e: PointerEvent, k: number) {
  if (e.button > 0 || !editable.value) return
  e.preventDefault() // keep focus (and the keyboard) where it is
  stepBy(k)
  stopRepeat()
  delay = setTimeout(() => (repeat = setInterval(() => stepBy(k), 60)), 400)
}
function onButtonClick(e: MouseEvent, k: number) {
  // Keyboard / assistive-tech activation (pointer presses were handled on pointerdown).
  if (e.detail === 0) stepBy(k)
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
      `wk-field--${variant}`,
      'wk-number-input',
      `wk-number-input--${controls}`,
      {
        'wk-field--focused': focused,
        'wk-field--floated': focused || text !== '' || !!placeholder || !!prefix,
        'wk-field--error': hasError,
        'wk-field--disabled': disabled,
        'wk-field--has-label': !!label,
      },
    ]"
  >
    <div class="wk-field__container" @click="control?.focus()">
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
            :aria-valuemin="min"
            :aria-valuemax="max"
            :aria-invalid="hasError ? 'true' : undefined"
            :aria-describedby="joinIds($attrs['aria-describedby'], supportText ? supportId : undefined)"
            @input="onInput"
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
      <fieldset v-if="variant === 'outlined'" class="wk-field__outline" aria-hidden="true">
        <legend class="wk-field__notch"><span v-if="label">{{ label }}{{ required ? ' *' : '' }}</span></legend>
      </fieldset>
    </div>
    <div v-if="supportText" :id="supportId" class="wk-field__support">
      <span class="wk-field__support-text" aria-live="polite">{{ supportText }}</span>
    </div>
  </div>
</template>
