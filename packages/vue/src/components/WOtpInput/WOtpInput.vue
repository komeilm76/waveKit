<script setup lang="ts">
/**
 * WOtpInput — a one-time code in separate boxes.
 *
 * One real `<input>` lies over the boxes (the boxes are only drawn), so the platform features of a
 * single field still work:
 *  - SMS code autofill (`autocomplete="one-time-code"`) and password managers;
 *  - pasting the whole code anywhere; undo; screen readers read one field ("Verification code,
 *    4 of 6 characters"), not six unnamed inputs.
 *
 * Behaviour:
 *  - `type="number"` (digit keypad, digits only) or `text` (letters and digits, upper-cased with
 *    `uppercase`). Other characters are dropped, also from pasted text ("123-456" → "123456").
 *  - The caret stays at the end: typing fills the next box, Backspace clears the last.
 *  - `complete` fires once the code is full.
 *  - `split` adds a visual gap (`split: 3` → 123 456). `mask` hides the characters.
 *  - Field conventions: `label`, `helper`, `error`, `disabled`, `readonly`, `name`, `autofocus`.
 *  - `glass` (or the site-wide setting; liquid-glass.md §19): the boxes are frosted glass tiles. The
 *    active one lifts on a spring with an accent rim and glow; each character drops in (a small
 *    swell that settles); a light follows the pointer through the tiles, and a press gives the row.
 *    An error rims them red and wobbles the row once.
 */
import { toAsciiDigits } from '@wavekit/core'
import { computed, onMounted, ref, useAttrs, useId, watch } from 'vue'
import { joinIds } from '../../utils/ids.ts'
import { holdsComposition } from '../../utils/field.ts'
import { useGlassTouch, useGlassWobble } from '../../utils/glassTouch.ts'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'
import { useGlass } from '../../composables/useGlass.ts'
import type { GlassPreference } from '../../context.ts'

defineOptions({ name: 'WOtpInput', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    length?: number
    type?: 'number' | 'text'
    /** Accessible name (and visible label above the boxes). */
    label?: string
    helper?: string
    error?: string | boolean
    disabled?: boolean
    readonly?: boolean
    mask?: boolean
    uppercase?: boolean
    /** Insert a visual gap after this many boxes. */
    split?: number
    name?: string
    id?: string
    autofocus?: boolean
    /** Liquid Glass (`true` adaptive, `'dark'` white text over photos); `false` opts out of the site-wide setting. */
    glass?: GlassPreference
  }>(),
  { length: 6, type: 'number', label: 'Verification code', helper: undefined, error: undefined, split: undefined, name: undefined, id: undefined, glass: undefined },
)
const glassTint = useGlass(() => props.glass)
const glassTouch = useGlassTouch({ swell: 4, enabled: () => glassTint.value !== null && !props.disabled && !props.readonly })
const model = defineModel<string>({ default: '' })
const emit = defineEmits<{ complete: [code: string]; focus: [e: FocusEvent]; blur: [e: FocusEvent] }>()

const attrs = useAttrs()
const autoId = useId()
const inputId = computed(() => props.id ?? `wk-otp-${autoId}`)
const labelId = computed(() => `${inputId.value}-label`)
const supportId = computed(() => `${inputId.value}-support`)
const input = ref<HTMLInputElement | null>(null)
const focused = ref(false)
const hasError = computed(() => Boolean(props.error))
// One wobble as an error appears (a wrong code just entered), never for an error it mounts with.
const reducedMotion = useReducedMotion()
const wobble = useGlassWobble(() => hasError.value, () => glassTint.value !== null && !props.disabled && !reducedMotion.value)
const supportText = computed(() => (typeof props.error === 'string' ? props.error : '') || props.helper || '')
const inputAttrs = computed(() => {
  const { class: _c, style: _s, 'aria-describedby': _d, ...rest } = attrs
  return rest
})

function clean(v: string): string {
  // Codes are ASCII: Persian / Arabic-Indic / full-width digits typed on a phone keyboard count as digits.
  const ascii = toAsciiDigits(v)
  let s = props.type === 'number' ? ascii.replace(/\D/g, '') : ascii.replace(/[^\p{L}\p{N}]/gu, '')
  if (props.uppercase) s = s.toUpperCase()
  return s.slice(0, props.length)
}
const chars = computed(() => [...clean(model.value ?? '')])
const active = computed(() => Math.min(chars.value.length, props.length - 1))

watch(
  () => chars.value.join(''),
  (code, before) => {
    if (code.length === props.length && code !== before) emit('complete', code)
  },
)
function pinCaret() {
  const el = input.value
  if (!el || document.activeElement !== el) return
  const end = el.value.length
  if (el.selectionStart !== end || el.selectionEnd !== end) el.setSelectionRange(end, end)
}
function onInput(e: Event) {
  // Composing too: Android keyboards compose every word on a text keyboard (letter codes), and
  // waiting for `compositionend` left the boxes empty until a space or blur. Full-width digits from a
  // CJK input method still wait for it (rewriting them mid-composition would double them).
  const el = e.target as HTMLInputElement
  const v = clean(el.value)
  if (v !== el.value && holdsComposition(e, el.value)) return
  if (el.value !== v) el.value = v
  model.value = v
  pinCaret()
}
function onFocus(e: FocusEvent) {
  focused.value = true
  requestAnimationFrame(pinCaret)
  emit('focus', e)
}
function onBlur(e: FocusEvent) {
  focused.value = false
  emit('blur', e)
}
onMounted(() => {
  if (props.autofocus && !props.disabled) input.value?.focus()
})
defineExpose({ focus: () => input.value?.focus(), blur: () => input.value?.blur(), clear: () => (model.value = ''), el: input })
</script>

<template>
  <div
    :class="[
      'wk-otp',
      { 'wk-otp--focused': focused, 'wk-otp--error': hasError, 'wk-otp--disabled': disabled, 'wk-otp--glass': !!glassTint, 'wk-otp--glass-dark': glassTint === 'dark', 'wk-otp--wobble': wobble },
      attrs.class,
    ]"
    :style="attrs.style as never"
  >
    <label :id="labelId" class="wk-otp__label" :for="inputId">{{ label }}</label>
    <div class="wk-otp__field" :style="{ '--wk-otp-length': length }" v-on="glassTouch">
      <div class="wk-otp__slots" aria-hidden="true">
        <template v-for="i in length" :key="i">
          <span v-if="split && i > 1 && (i - 1) % split === 0" class="wk-otp__split" />
          <span
            :class="[
              'wk-otp__slot',
              { 'wk-otp__slot--filled': i <= chars.length, 'wk-otp__slot--active': focused && !readonly && i - 1 === active },
            ]"
          >{{ i <= chars.length ? (mask ? '•' : chars[i - 1]) : '' }}</span>
        </template>
      </div>
      <input
        :id="inputId"
        ref="input"
        v-bind="inputAttrs"
        class="wk-otp__input"
        :type="mask ? 'password' : 'text'"
        :inputmode="type === 'number' ? 'numeric' : 'text'"
        :pattern="type === 'number' ? '[0-9]*' : undefined"
        autocomplete="one-time-code"
        autocapitalize="off"
        autocorrect="off"
        spellcheck="false"
        :value="chars.join('')"
        :name="name"
        :disabled="disabled"
        :readonly="readonly"
        :aria-invalid="hasError ? 'true' : undefined"
        :aria-describedby="joinIds($attrs['aria-describedby'], supportText ? supportId : undefined)"
        @input="onInput"
        @compositionend="onInput"
        @focus="onFocus"
        @blur="onBlur"
        @select="pinCaret"
        @click="pinCaret"
        @keyup="pinCaret"
      />
    </div>
    <!-- Always rendered so the live region exists before the first error. -->
    <div :id="supportId" :class="['wk-otp__support', { 'wk-otp__support--empty': !supportText }]" aria-live="polite">{{ supportText }}</div>
  </div>
</template>
