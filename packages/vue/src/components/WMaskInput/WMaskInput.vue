<script setup lang="ts">
/**
 * WMaskInput — a text field that formats as you type: phone numbers, card numbers, codes
 * (`mask="(###) ###-####"`). Vuetify's `v-mask-input`, on WTextField.
 *
 *  - **Tokens:** `#` a digit, `A` / `a` a letter (upper- / lower-cased), `N` / `n` a letter or digit
 *    (upper- / lower-cased), `X` a letter or digit as typed, `*` any visible character. Anything else
 *    is written by the mask; a backslash makes a token character literal (`\#`). Add your own with `tokens`.
 *    Presets by name: `credit-card`, `phone`, `date`, `iso-date`, `time`, `time-seconds`,
 *    `postal-code-ca`.
 *  - **Several masks** for values of different lengths (`['#####', '#####-####']`): the shape grows
 *    into the next one as you type.
 *  - **Typing:** characters that fit no slot are dropped; literals appear once a character after
 *    them is typed; pasted text in either shape is taken. Backspace / Delete next to a literal
 *    removes the nearest typed character. Persian and Arabic-Indic digits are read as digits.
 *  - **Model:** the typed characters alone (`5551234567`), or the formatted text with
 *    `returnMasked`. `complete` fires when every slot is filled (again for each new complete value,
 *    e.g. a paste over a full one); `change` when the field is left
 *    with a different value.
 *  - **Format hint** (`formatHint`, on by default): while focused, the rest of the shape shows
 *    dimmed after the text (`(55` + `_) ___-____`). Empty, the shape is the placeholder.
 *  - **Incomplete values:** leaving the field with a partly filled mask shows an error (the text is
 *    kept), unless `allowIncomplete`.
 *  - Masked values read left to right (also in RTL pages, aligned to the start there). Pass
 *    `dir="auto"` for masks of right-to-left letters. A digit-only mask brings up a numeric keyboard.
 *  - Everything else is WTextField's: `label`, `helper`, `error`, `variant`, `glass`, `size`,
 *    `prefix` / `suffix`, `clearable`, `loading`, `disabled`, `readonly`, `required`, and the
 *    `leading` / `trailing` slots. Attributes and listeners go to the `<input>`.
 */
import { isNumericMask, maskHint, maskRemove, maskText, type MaskResult, type MaskSpec, type MaskTokens } from '@wavekit/core'
import { computed, mergeProps, ref, useAttrs, watch } from 'vue'
import WTextField from '../WTextField/WTextField.vue'
import { useFormatHint } from '../../utils/format-hint.ts'
import { densityAttrs, type Density } from '../../utils/density.ts'
import { holdsComposition, type FieldSize, type FieldVariant } from '../../utils/field.ts'
import type { GlassPreference } from '../../context.ts'

// Attributes (aria-*, data-*, listeners) go to the text field (→ its <input>); class/style to the wrapper.
defineOptions({ name: 'WMaskInput', inheritAttrs: false })

const model = defineModel<string>({ default: '' })
const props = withDefaults(
  defineProps<{
    /** The shape: tokens and literals (`(###) ###-####`), a preset name, or several masks by length. */
    mask: MaskSpec
    /** Extra or replacement tokens: `{ H: { pattern: /[0-9a-f]/i, transform: (c) => c.toUpperCase() } }`. */
    tokens?: MaskTokens
    /** The model holds the formatted text (`(555) 123-4567`) instead of the typed characters alone. */
    returnMasked?: boolean
    label?: string
    helper?: string
    /** `true` for an error state, or a message string. Shown over the incomplete-value error. */
    error?: string | boolean
    /** `filled` (default), `outlined`, or `underlined` (a bottom line only: dense forms, inline editing). */
    variant?: FieldVariant
    /** Liquid Glass field (`true` adaptive, `'dark'`); `false` opts out of the site-wide setting. */
    glass?: GlassPreference
    /** Height: `xs` 40 · `sm` 48 · `md` 56 (default) · `lg` 64 · `xl` 72 px. */
    size?: FieldSize
    /** The field's density, cascaded to the inner field: `default` (roomiest), `comfortable`, `compact` (densest). Unset inherits the nearest `[data-density]`. */
    density?: Density
    /** Shown while empty (default: the shape, `(___) ___-____`). `""` for none. */
    placeholder?: string
    /** The character that stands for an open slot in the shape and the hint. */
    placeholderChar?: string
    /** Dimmed rest-of-shape hint after the typed text while focused. */
    formatHint?: boolean
    /** Leaving the field with a partly filled mask is fine (no error). */
    allowIncomplete?: boolean
    prefix?: string
    suffix?: string
    clearable?: boolean
    /** Busy (async validation, a lookup): a spinner at the end, and `aria-busy` on the input. */
    loading?: boolean
    disabled?: boolean
    /** Focusable and submitted, but not editable. */
    readonly?: boolean
    required?: boolean
    /** Form field name: a hidden input submits the model value. */
    name?: string
    id?: string
    /** e.g. `tel`, `cc-number`, `postal-code`. */
    autocomplete?: string
    labels?: { incomplete?: string }
  }>(),
  {
    tokens: undefined,
    label: undefined,
    helper: undefined,
    error: undefined,
    variant: 'filled',
    glass: undefined,
    size: 'md',
    placeholder: undefined,
    placeholderChar: '_',
    formatHint: true,
    prefix: undefined,
    suffix: undefined,
    name: undefined,
    id: undefined,
    autocomplete: undefined,
    labels: () => ({}),
  },
)
const emit = defineEmits<{
  /** Every slot of the mask is filled (once per completed value). */
  complete: [value: string]
  /** The field was left with a different value than it was entered with. */
  change: [value: string]
  focus: [e: FocusEvent]
  blur: [e: FocusEvent]
  clear: []
}>()
defineSlots<{ leading?: () => unknown; trailing?: () => unknown }>()

const options = computed(() => ({ mask: props.mask, tokens: props.tokens }))
const shape = computed(() => maskHint('', options.value, props.placeholderChar))

const text = ref('')
const complete = ref(false)
/** The last complete value: `complete` fires again only for a different one (a paste over a full value). */
let completed = ''
const incomplete = ref(false)
const focused = ref(false)
const wrap = ref<HTMLElement | null>(null)
const input = () => wrap.value?.querySelector<HTMLInputElement>('input.wk-field__input') ?? null

const valueOf = (r: Pick<MaskResult, 'text' | 'raw'>) => (props.returnMasked ? r.text : r.raw)

/** Show the model in the field, unless it already shows it (keeps the caret while typing). */
function show() {
  const r = maskText(model.value ?? '', 0, options.value)
  const current = maskText(text.value, 0, options.value)
  if (valueOf(current) === (model.value ?? '') && current.text === text.value) return
  text.value = r.text
  complete.value = r.complete && !!r.raw
  completed = complete.value ? valueOf(r) : ''
  incomplete.value = false
}
watch([model, options, () => props.returnMasked], show, { immediate: true })

function apply(el: HTMLInputElement, r: MaskResult) {
  if (el.value !== r.text) el.value = r.text
  text.value = r.text
  // Only when it moves: setting the selection resets a keyboard's composition (Android).
  if (document.activeElement === el && (el.selectionStart !== r.caret || el.selectionEnd !== r.caret)) el.setSelectionRange(r.caret, r.caret)
  const value = valueOf(r)
  if (value !== model.value) model.value = value
  const done = r.complete && !!r.raw
  if (done && value !== completed) emit('complete', value)
  completed = done ? value : ''
  complete.value = done
  // The incomplete error clears as soon as the text is complete or empty again.
  if (done || !r.text) incomplete.value = false
}
/** The field as it was right before the browser's own edit (set in `beforeinput`). */
let before: { value: string; caret: number; collapsed: boolean } | null = null
const deleteDirection = (inputType: string) =>
  inputType === 'deleteContentBackward' ? 'backward' : inputType === 'deleteContentForward' ? 'forward' : null

function onInput(e: Event) {
  // Composing too: Android keyboards compose every word on a text keyboard (a letter mask, the colour
  // picker's hex), and waiting for `compositionend` left the text unformatted and the value stale
  // until a space or blur. Text that already fits is left alone (the composition goes on).
  const el = e.target as HTMLInputElement
  const r = maskText(el.value, el.selectionStart ?? el.value.length, options.value)
  if (r.text !== el.value && holdsComposition(e, el.value)) return
  const prev = before
  before = null
  // The browser deleted on its own (Android keyboards send no usable keydown, and `beforeinput`
  // could not be cancelled) and took only a literal — which re-masking puts straight back, so the
  // key would do nothing (forward delete got stuck for good). Remove the nearest typed character,
  // as the keydown path does.
  const dir = deleteDirection((e as InputEvent).inputType ?? '')
  if (dir && prev?.collapsed && r.raw === maskText(prev.value, 0, options.value).raw) {
    const fixed = maskRemove(prev.value, prev.caret, dir, options.value)
    if (fixed) return apply(el, fixed)
  }
  apply(el, r)
}
/** Android keyboards report Backspace / Delete as `Unidentified` keydowns; `beforeinput` names them. */
function onBeforeinput(e: InputEvent) {
  const el = e.target as HTMLInputElement
  const caret = el.selectionStart ?? 0
  before = { value: el.value, caret, collapsed: caret === el.selectionEnd }
  // Not cancelable (some IMEs): the browser edits anyway, so `onInput` corrects it afterwards.
  if (!e.cancelable || e.isComposing || props.disabled || props.readonly || !before.collapsed) return
  const dir = deleteDirection(e.inputType)
  if (!dir) return
  const r = maskRemove(el.value, caret, dir, options.value)
  if (!r) return
  e.preventDefault()
  before = null
  apply(el, r)
}
function onKeydown(e: KeyboardEvent) {
  if (e.isComposing || props.disabled || props.readonly) return
  if (e.key !== 'Backspace' && e.key !== 'Delete') return
  if (e.altKey || e.ctrlKey || e.metaKey) return // word / line deletion: let the input do it, then re-mask
  const el = e.target as HTMLInputElement
  const caret = el.selectionStart ?? 0
  if (caret !== el.selectionEnd) return
  const r = maskRemove(el.value, caret, e.key === 'Backspace' ? 'backward' : 'forward', options.value)
  if (!r) return
  e.preventDefault()
  apply(el, r)
}

let entered = ''
function onFocus(e: FocusEvent) {
  focused.value = true
  entered = model.value ?? ''
  emit('focus', e)
}
function onBlur(e: FocusEvent) {
  focused.value = false
  if (!props.readonly && !props.disabled) incomplete.value = !props.allowIncomplete && !!text.value && !complete.value
  if ((model.value ?? '') !== entered) emit('change', model.value ?? '')
  emit('blur', e)
}
function onClear() {
  // WTextField has emptied the text (its v-model); empty the value with it.
  model.value = ''
  complete.value = false
  completed = ''
  incomplete.value = false
  emit('clear')
}

const hintText = computed(() => (props.formatHint ? maskHint(text.value, options.value, props.placeholderChar) : ''))
const hintShown = computed(() => focused.value && !props.readonly && !props.disabled && !!text.value && !!hintText.value)
const { hintBox, hintEl } = useFormatHint({ wrap, input, shown: hintShown, deps: [hintText, text] })

const attrs = useAttrs()
/** To the <input> (through WTextField). The caller's attributes win (`dir="auto"`, `inputmode`); their listeners run too. */
const inputAttrs = computed(() =>
  mergeProps(
    { dir: 'ltr', inputmode: isNumericMask(options.value) ? 'numeric' : 'text', spellcheck: 'false', onInput, onKeydown, onBeforeinput, onCompositionend: onInput },
    { ...attrs, class: undefined, style: undefined },
  ),
)
const incompleteText = computed(() => props.labels.incomplete ?? `Complete the format ${shape.value}`)
const shownError = computed(() => props.error || (incomplete.value ? incompleteText.value : undefined))

defineExpose({
  focus: () => input()?.focus(),
  blur: () => input()?.blur(),
  /** Every slot is filled. */
  isComplete: () => complete.value,
  /** The formatted text shown in the field. */
  maskedValue: () => text.value,
})
</script>

<template>
  <div ref="wrap" v-bind="densityAttrs(density)" :class="['wk-mask-input', $attrs.class]" :style="($attrs.style as any)">
    <WTextField
      v-bind="inputAttrs"
      :id="id"
      v-model="text"
      :label="label"
      :helper="helper"
      :error="shownError"
      :variant="variant"
      :glass="glass"
      :size="size"
      :placeholder="placeholder ?? shape"
      :prefix="prefix"
      :suffix="suffix"
      :clearable="clearable"
      :loading="loading"
      :disabled="disabled"
      :readonly="readonly"
      :required="required"
      :autocomplete="autocomplete ?? 'off'"
      @focus="onFocus"
      @blur="onBlur"
      @clear="onClear"
    >
      <template v-if="$slots.leading" #leading><slot name="leading" /></template>
      <template v-if="$slots.trailing" #trailing><slot name="trailing" /></template>
    </WTextField>
    <div v-if="hintShown" class="wk-mask-input__hint" aria-hidden="true" :style="hintBox">
      <span class="wk-mask-input__typed">{{ text }}</span><span ref="hintEl">{{ hintText }}</span>
    </div>
    <input v-if="name" type="hidden" :name="name" :value="model ?? ''" />
  </div>
</template>
