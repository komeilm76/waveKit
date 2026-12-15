<script setup lang="ts">
/**
 * WTextField — text input with floating label (filled or outlined), helper / error text,
 * counter, prefix/suffix, clear button, password reveal and multi-line mode.
 *
 * UX & a11y details:
 * - Real `<label for>` + `aria-describedby` for helper/error, `aria-invalid` on error.
 * - Error text lives in a polite live region; the field gives one gentle shake when an error
 *   appears (removed under reduced motion). A glass field wobbles its glass instead, and only when
 *   it is not being typed in (useFieldGlass).
 * - Input font-size is ≥ 16 px so iOS Safari never zooms the page on focus.
 * - Outlined variant uses a notched outline so the floating label never overlaps the border.
 * - Multi-line grows with content (`field-sizing: content`, graceful fallback).
 */
import { computed, nextTick, ref, useAttrs, useId, watch } from 'vue'
import { joinIds } from '../../utils/ids.ts'
import { useFieldGlass, type FieldSize, type FieldVariant } from '../../utils/field.ts'
import { densityAttrs, type Density } from '../../utils/density.ts'
import type { GlassPreference } from '../../context.ts'
import WGlass from '../WGlass/WGlass.vue'
import WSpinner from '../WSpinner/WSpinner.vue'

defineOptions({ name: 'WTextField', inheritAttrs: false })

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
    type?: string
    placeholder?: string
    helper?: string
    /** `true` for an error state, or a message string. */
    error?: string | boolean
    disabled?: boolean
    readonly?: boolean
    required?: boolean
    clearable?: boolean
    maxlength?: number
    counter?: boolean
    prefix?: string
    suffix?: string
    multiline?: boolean
    rows?: number
    id?: string
    name?: string
    autocomplete?: string
    /** Busy (async validation, a lookup): a spinner at the end, and `aria-busy` on the input. */
    loading?: boolean
  }>(),
  {
    variant: 'filled',
    glass: undefined,
    size: 'md',
    type: 'text',
    rows: 3,
    label: undefined,
    placeholder: undefined,
    helper: undefined,
    error: undefined,
    maxlength: undefined,
    prefix: undefined,
    suffix: undefined,
    id: undefined,
    name: undefined,
    autocomplete: undefined,
  },
)
const model = defineModel<string>({ default: '' })
const emit = defineEmits<{ clear: []; focus: [e: FocusEvent]; blur: [e: FocusEvent] }>()
defineSlots<{ leading?: () => unknown; trailing?: () => unknown }>()

const attrs = useAttrs()
const autoId = useId()
const inputId = computed(() => props.id ?? `wk-field-${autoId}`)
const supportId = computed(() => `${inputId.value}-support`)
const control = ref<HTMLInputElement | HTMLTextAreaElement | null>(null)
const focused = ref(false)
const revealed = ref(false)
const shaking = ref(false)

const hasError = computed(() => Boolean(props.error))
const fieldGlass = useFieldGlass(
  () => props.glass,
  () => props.variant,
  () => props.size,
  () => ({ error: hasError.value, focused: focused.value, locked: props.disabled || props.readonly }),
)
const errorText = computed(() => (typeof props.error === 'string' ? props.error : ''))
const supportText = computed(() => errorText.value || props.helper || '')
const filled = computed(() => model.value !== '' && model.value != null)
/** Native inputs that always draw their own text (`mm/dd/yyyy`, `--:--`, a colour swatch, "No file chosen"). */
const SELF_FILLED = new Set(['date', 'time', 'datetime-local', 'month', 'week', 'color', 'file'])
const floated = computed(() => focused.value || filled.value || Boolean(props.placeholder) || Boolean(props.prefix) || SELF_FILLED.has(props.type))
const isPassword = computed(() => props.type === 'password')
const inputType = computed(() => (isPassword.value && revealed.value ? 'text' : props.type))
const rootAttrs = computed(() => ({ ...densityAttrs(props.density), class: attrs.class, style: attrs.style }))
const inputAttrs = computed(() => {
  const { class: _c, style: _s, ...rest } = attrs
  return rest
})

// Plain fields shake once when an error appears; glass fields wobble instead (useFieldGlass).
watch(hasError, (now, before) => {
  if (now && !before && !fieldGlass.tint.value) {
    shaking.value = false
    void nextTick(() => (shaking.value = true))
  }
})

function onInput(e: Event) {
  model.value = (e.target as HTMLInputElement).value
}
function clear() {
  model.value = ''
  emit('clear')
  control.value?.focus()
}
/** A click on the field's padding focuses the input — but not a click on a control of its own in
 * the `leading` / `trailing` slots (a picker toggle, an icon button), which keeps its focus. */
function onContainerClick(e: MouseEvent) {
  const hit = (e.target as Element | null)?.closest('button, a[href], input, select, textarea, [tabindex]')
  if (hit && hit !== control.value) return
  control.value?.focus()
}
function onFocus(e: FocusEvent) {
  focused.value = true
  emit('focus', e)
}
function onBlur(e: FocusEvent) {
  focused.value = false
  emit('blur', e)
}
defineExpose({ focus: () => control.value?.focus(), blur: () => control.value?.blur(), el: control })
</script>

<template>
  <div
    v-bind="rootAttrs"
    :class="[
      'wk-field',
      ...fieldGlass.classes.value,
      { [`wk-field--${size}`]: size !== 'md' },
      {
        'wk-field--focused': focused,
        'wk-field--floated': floated,
        'wk-field--error': hasError,
        'wk-field--disabled': disabled,
        'wk-field--readonly': readonly && !disabled,
        'wk-field--loading': loading,
        'wk-field--multiline': multiline,
        'wk-field--has-label': !!label,
        'wk-animate wk-animate--shake-x': shaking,
      },
    ]"
    @animationend="shaking = false"
  >
    <div v-on="fieldGlass.pointer" class="wk-field__container" @click="onContainerClick">
      <WGlass v-if="fieldGlass.tint.value" v-bind="fieldGlass.layer.value" />
      <span v-if="$slots.leading" class="wk-field__icon wk-field__icon--leading"><slot name="leading" /></span>
      <div class="wk-field__body">
        <label v-if="label" class="wk-field__label" :for="inputId">
          {{ label }}<span v-if="required" class="wk-field__required" aria-hidden="true">*</span>
        </label>
        <div class="wk-field__row">
          <span v-if="prefix" class="wk-field__affix" aria-hidden="true">{{ prefix }}</span>
          <textarea
            v-if="multiline"
            :id="inputId"
            ref="control"
            v-bind="inputAttrs"
            class="wk-field__input"
            :value="model"
            :rows="rows"
            :placeholder="placeholder"
            :disabled="disabled"
            :readonly="readonly"
            :required="required"
            :maxlength="maxlength"
            :name="name"
            :autocomplete="autocomplete"
            :aria-invalid="hasError ? 'true' : undefined"
            :aria-busy="loading ? 'true' : undefined"
            :aria-describedby="joinIds($attrs['aria-describedby'], supportText || counter ? supportId : undefined)"
            @input="onInput"
            @focus="onFocus"
            @blur="onBlur"
          />
          <input
            v-else
            :id="inputId"
            ref="control"
            v-bind="inputAttrs"
            class="wk-field__input"
            :type="inputType"
            :value="model"
            :placeholder="placeholder"
            :disabled="disabled"
            :readonly="readonly"
            :required="required"
            :maxlength="maxlength"
            :name="name"
            :autocomplete="autocomplete"
            :aria-invalid="hasError ? 'true' : undefined"
            :aria-busy="loading ? 'true' : undefined"
            :aria-describedby="joinIds($attrs['aria-describedby'], supportText || counter ? supportId : undefined)"
            @input="onInput"
            @focus="onFocus"
            @blur="onBlur"
          />
          <span v-if="suffix" class="wk-field__affix" aria-hidden="true">{{ suffix }}</span>
        </div>
      </div>
      <WSpinner v-if="loading" class="wk-field__spinner" :size="20" />
      <button
        v-if="clearable && filled && !disabled && !readonly"
        type="button"
        class="wk-field__action"
        aria-label="Clear"
        @pointerdown.prevent
        @click.stop="clear"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" /></svg>
      </button>
      <button
        v-if="isPassword"
        type="button"
        class="wk-field__action"
        :aria-label="revealed ? 'Hide password' : 'Show password'"
        :aria-pressed="revealed ? 'true' : 'false'"
        :disabled="disabled"
        @pointerdown.prevent
        @click.stop="revealed = !revealed"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path v-if="revealed" d="M12 16q1.88 0 3.19-1.31Q16.5 13.38 16.5 11.5t-1.31-3.19Q13.88 7 12 7T8.81 8.31Q7.5 9.63 7.5 11.5t1.31 3.19Q10.13 16 12 16Zm0-1.8q-1.13 0-1.91-.79-.79-.78-.79-1.91t.79-1.91q.78-.79 1.91-.79t1.91.79q.79.78.79 1.91t-.79 1.91q-.78.79-1.91.79Zm0 4.8q-3.65 0-6.65-2.04T1 11.5q1.35-3.42 4.35-5.46T12 4q3.65 0 6.65 2.04T23 11.5q-1.35 3.42-4.35 5.46T12 19Z" />
          <path v-else d="m19.8 22.6-4.2-4.15q-.88.28-1.76.41-.89.14-1.84.14-3.78 0-6.73-2.09Q2.33 14.83 1 11.5q.53-1.33 1.33-2.47.8-1.15 1.82-2.08L1.4 4.2l1.4-1.4 18.4 18.4ZM12 16q.28 0 .53-.03.25-.02.52-.07l-5.4-5.4q-.05.27-.07.52-.03.25-.03.48 0 1.88 1.31 3.19Q10.13 16 12 16Zm7.3.45-3.18-3.15q.18-.42.28-.86.1-.44.1-.94 0-1.88-1.31-3.19Q13.88 7 12 7q-.5 0-.94.1-.44.1-.86.3L7.65 4.85q1.03-.43 2.1-.64Q10.83 4 12 4q3.78 0 6.73 2.09Q21.68 8.18 23 11.5q-.58 1.48-1.51 2.75-.94 1.28-2.19 2.2Z" />
        </svg>
      </button>
      <span v-if="$slots.trailing" class="wk-field__icon wk-field__icon--trailing"><slot name="trailing" /></span>
      <fieldset v-if="fieldGlass.outlined.value" class="wk-field__outline" aria-hidden="true">
        <legend class="wk-field__notch"><span v-if="label">{{ label }}{{ required ? ' *' : '' }}</span></legend>
      </fieldset>
    </div>
    <!-- Always rendered: a live region must exist before its text changes, or the first error is
         never announced. Empty, it collapses (`--empty`). -->
    <div :id="supportId" :class="['wk-field__support', { 'wk-field__support--empty': !supportText && !counter }]">
      <span class="wk-field__support-text" aria-live="polite">{{ supportText }}</span>
      <span v-if="counter" class="wk-field__counter">{{ model.length }}<template v-if="maxlength"> / {{ maxlength }}</template></span>
    </div>
  </div>
</template>
