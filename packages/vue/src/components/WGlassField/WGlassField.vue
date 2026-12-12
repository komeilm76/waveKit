<script setup lang="ts">
/**
 * WGlassField — a text field on Liquid Glass: the iOS 26 search and text field (a glass capsule
 * with a leading icon, the text and a clear button), for fields that float over content, such as
 * a search field in a bottom toolbar or over a map or photo.
 *
 * - Sizes: `md` 48 px (iOS 26's toolbar search field), `sm` 36 px. Input text is 17 px (16 px in
 *   `sm`), never below 16 px, so iOS Safari does not zoom the page on focus.
 * - `type="search"` adds the magnifier, Esc clears the text first (then reaches the dialog or
 *   alert), and Enter emits `submit`. The native cancel button is replaced by the clear button.
 * - Accessible name: `label` is a real `<label for>` (visually hidden unless `showLabel`; a
 *   placeholder is no label). Helper and error text are linked with `aria-describedby`; the
 *   error is announced politely and sets `aria-invalid`.
 * - Glass on glass refracts only the panel under it, so a field inside a WGlassAlert (or with
 *   `flat`) draws a faint fill instead, as iOS draws an alert's text field.
 *
 * @deprecated Use `<WTextField glass>` (every field built on the field styles takes `glass`), or
 * `<WSearch glass>` for the search capsule. Removed in the next major release.
 */
import { computed, inject, ref, useAttrs, useId } from 'vue'
import { warnDeprecated } from '../../utils/deprecate.ts'
import { joinIds } from '../../utils/ids.ts'
import WGlass from '../WGlass/WGlass.vue'
import { GLASS_ALERT_KEY } from '../WGlassAlert/WGlassAlert.vue'
import WSpinner from '../WSpinner/WSpinner.vue'

defineOptions({ name: 'WGlassField', inheritAttrs: false })
warnDeprecated('WGlassField', '<WTextField glass>, or <WSearch glass> for search')

const props = withDefaults(
  defineProps<{
    /** The accessible name (a `<label>`). Visually hidden unless `showLabel`. */
    label: string
    /** Show the label above the field. */
    showLabel?: boolean
    /** Defaults to the label. */
    placeholder?: string
    type?: 'text' | 'search' | 'email' | 'url' | 'tel' | 'password' | 'number'
    /** Height: `md` 48 px (default), `sm` 36 px. */
    size?: 'sm' | 'md'
    /** `light` and `none` keep the theme's text colour; `dark` always carries white (for photos, video). */
    tint?: 'light' | 'dark' | 'none'
    /** A faint fill instead of glass (automatic inside a WGlassAlert). */
    flat?: boolean
    /** A clear button while there is text. */
    clearable?: boolean
    clearLabel?: string
    helper?: string
    /** `true` for an error state, or a message string. */
    error?: string | boolean
    disabled?: boolean
    readonly?: boolean
    required?: boolean
    /** Busy (a lookup): a spinner at the end, and `aria-busy` on the input. */
    loading?: boolean
    id?: string
    name?: string
    autocomplete?: string
    maxlength?: number
  }>(),
  {
    showLabel: false,
    placeholder: undefined,
    type: 'text',
    size: 'md',
    tint: 'light',
    flat: undefined,
    clearable: true,
    clearLabel: 'Clear',
    helper: undefined,
    error: undefined,
    id: undefined,
    name: undefined,
    autocomplete: undefined,
    maxlength: undefined,
  },
)
const model = defineModel<string>({ default: '' })
const emit = defineEmits<{ clear: []; submit: [value: string]; focus: [e: FocusEvent]; blur: [e: FocusEvent] }>()
defineSlots<{
  /** Replaces the leading icon (the magnifier for `type="search"`). */
  leading?: () => unknown
  /** After the text, e.g. a dictation button. */
  trailing?: () => unknown
}>()

const attrs = useAttrs()
const autoId = useId()
const inAlert = inject(GLASS_ALERT_KEY, null)
const isFlat = computed(() => props.flat ?? Boolean(inAlert))
const inputId = computed(() => props.id ?? `wk-glass-field-${autoId}`)
const supportId = computed(() => `${inputId.value}-support`)
const control = ref<HTMLInputElement | null>(null)
const focused = ref(false)

const hasError = computed(() => Boolean(props.error))
const errorText = computed(() => (typeof props.error === 'string' ? props.error : ''))
const supportText = computed(() => errorText.value || props.helper || '')
const filled = computed(() => model.value !== '' && model.value != null)
const isSearch = computed(() => props.type === 'search')
const showClear = computed(() => props.clearable && filled.value && !props.disabled && !props.readonly)
const rootAttrs = computed(() => ({ class: attrs.class, style: attrs.style }))
const inputAttrs = computed(() => {
  const { class: _c, style: _s, ...rest } = attrs
  return rest
})
/** A capsule of thin glass: the bend stays in the rim, clear of the text. */
const glassProps = computed<Record<string, unknown>>(() =>
  isFlat.value ? {} : { radius: 999, bezel: props.size === 'sm' ? 10 : 14, thickness: props.size === 'sm' ? 16 : 22, blur: 2, specular: 0.55, tint: props.tint },
)

function onInput(e: Event) {
  model.value = (e.target as HTMLInputElement).value
}
function clear() {
  model.value = ''
  emit('clear')
  control.value?.focus()
}
function onKeydown(e: KeyboardEvent) {
  if (e.isComposing) return
  // A search field's Esc clears the text first; with nothing to clear it reaches the dialog or alert.
  if (e.key === 'Escape' && isSearch.value && filled.value && !props.readonly) {
    e.preventDefault()
    e.stopPropagation()
    model.value = ''
    emit('clear')
  } else if (e.key === 'Enter') {
    emit('submit', model.value)
  }
}
/** A click on the capsule's padding focuses the input, but not a click on a control of its own. */
function onBoxClick(e: MouseEvent) {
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
      'wk-glass-field',
      `wk-glass-field--${size}`,
      {
        'wk-glass-field--flat': isFlat,
        'wk-glass-field--dark': !isFlat && tint === 'dark',
        'wk-glass-field--focused': focused,
        'wk-glass-field--error': hasError,
        'wk-glass-field--disabled': disabled,
      },
    ]"
  >
    <label :for="inputId" :class="['wk-glass-field__label', { 'wk-visually-hidden': !showLabel }]">
      {{ label }}<span v-if="required" class="wk-glass-field__required" aria-hidden="true">*</span>
    </label>
    <component :is="isFlat ? 'div' : WGlass" v-bind="glassProps" class="wk-glass-field__box" @click="onBoxClick">
      <div class="wk-glass-field__row">
        <span v-if="$slots.leading || isSearch" class="wk-glass-field__icon" aria-hidden="true">
          <slot name="leading">
            <svg viewBox="0 0 24 24" focusable="false" fill="currentColor">
              <path d="M9.5 16q-2.73 0-4.61-1.89Q3 12.23 3 9.5t1.89-4.61Q6.77 3 9.5 3t4.61 1.89Q16 6.77 16 9.5q0 1.1-.35 2.08-.35.97-.95 1.72l5.6 5.6q.28.28.28.7 0 .42-.28.7-.27.28-.7.28-.42 0-.7-.28l-5.6-5.6q-.75.6-1.72.95Q10.6 16 9.5 16Zm0-2q1.88 0 3.19-1.31Q14 11.38 14 9.5t-1.31-3.19Q11.38 5 9.5 5T6.31 6.31Q5 7.63 5 9.5t1.31 3.19Q7.63 14 9.5 14Z" />
            </svg>
          </slot>
        </span>
        <input
          :id="inputId"
          ref="control"
          v-bind="inputAttrs"
          class="wk-glass-field__input"
          :type="type"
          :value="model"
          :placeholder="placeholder ?? label"
          :disabled="disabled"
          :readonly="readonly"
          :required="required"
          :maxlength="maxlength"
          :name="name"
          :autocomplete="autocomplete"
          :enterkeyhint="isSearch ? 'search' : undefined"
          :aria-invalid="hasError ? 'true' : undefined"
          :aria-busy="loading ? 'true' : undefined"
          :aria-describedby="joinIds($attrs['aria-describedby'], supportText ? supportId : undefined)"
          @input="onInput"
          @keydown="onKeydown"
          @focus="onFocus"
          @blur="onBlur"
        />
        <WSpinner v-if="loading" class="wk-glass-field__spinner" :size="18" />
        <button v-if="showClear" type="button" class="wk-glass-field__clear" :aria-label="clearLabel" @click.stop="clear">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <circle cx="12" cy="12" r="9" class="wk-glass-field__clear-disc" />
            <path d="m8.9 7.5 3.1 3.1 3.1-3.1 1.4 1.4-3.1 3.1 3.1 3.1-1.4 1.4-3.1-3.1-3.1 3.1-1.4-1.4 3.1-3.1-3.1-3.1Z" class="wk-glass-field__clear-cross" />
          </svg>
        </button>
        <span v-if="$slots.trailing" class="wk-glass-field__icon wk-glass-field__icon--trailing"><slot name="trailing" /></span>
      </div>
    </component>
    <!-- Always present: a live region inserted together with its text is often not announced. -->
    <div :id="supportId" class="wk-glass-field__support" aria-live="polite">{{ supportText }}</div>
  </div>
</template>
