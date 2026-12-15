<script setup lang="ts">
/**
 * WRadioGroup — `role="radiogroup"` container sharing name / value / disabled with its
 * WRadio children.
 *
 * Roving focus comes from the platform: radios that share a `name` form one tab stop, Tab
 * lands on the checked radio (or the first), and arrow keys move *and* select — including
 * RTL and wrap-around — in every browser and with every screen reader. Re-implementing
 * this in JS is what most kits do, and it's where their a11y bugs come from.
 */
import { computed, provide, ref, toRef, useId } from 'vue'
import { provideGlassScope, useGlass } from '../../composables/useGlass.ts'
import type { GlassPreference } from '../../context.ts'
import { focusLeaves, useExposedFocus } from '../../utils/focus.ts'
import { joinIds } from '../../utils/ids.ts'
import { RADIO_GROUP_KEY, type RadioValue } from './context.ts'

// Attributes go to the radiogroup root; a user aria-describedby is merged with the helper / error text.
defineOptions({ name: 'WRadioGroup', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    name?: string
    orientation?: 'vertical' | 'horizontal'
    disabled?: boolean
    /** Fixed values: radios stay focusable and announced (`aria-readonly`), changes swallowed (no dim, unlike `disabled`). */
    readonly?: boolean
    /** Error state; a string is shown instead of the helper text (e.g. from `useForm`). */
    error?: string | boolean
    helper?: string
    required?: boolean
    /** Liquid Glass for the radios (a scope, as `<WThemeProvider glass>`; a radio's own prop wins); `false` opts the group out. */
    glass?: GlassPreference
  }>(),
  { orientation: 'vertical', label: undefined, name: undefined, readonly: undefined, helper: undefined, error: undefined, glass: undefined },
)
const model = defineModel<RadioValue | null>({ default: null })
/** `blur` fires once focus leaves the whole group (moving between radios is not a blur). */
const emit = defineEmits<{ change: [value: RadioValue]; blur: [e: FocusEvent] }>()
defineSlots<{ default?: () => unknown; label?: () => unknown }>()

const uid = useId()
const labelId = `wk-radio-group-label-${uid}`
const helperId = `wk-radio-group-helper-${uid}`
const name = computed(() => props.name ?? `wk-radio-${uid}`)
const root = ref<HTMLElement | null>(null)
const supportText = computed(() => (typeof props.error === 'string' && props.error) || props.helper || '')
// Dark glass radios carry white text: so do the group's label and helper beside them.
const glassTint = useGlass(() => props.glass)
provideGlassScope(() => props.glass)

provide(RADIO_GROUP_KEY, {
  name,
  model,
  disabled: toRef(props, 'disabled'),
  readonly: computed(() => props.readonly === true),
  error: computed(() => Boolean(props.error)),
  select(value) {
    model.value = value
    emit('change', value)
  },
})
defineExpose({ focus: useExposedFocus() })
</script>

<template>
  <div
    ref="root"
    v-bind="$attrs"
    role="radiogroup"
    :class="['wk-radio-group', `wk-radio-group--${orientation}`, { 'wk-radio-group--error': !!error, 'wk-radio-group--glass-dark': glassTint === 'dark' }]"
    :aria-labelledby="label || $slots.label ? labelId : undefined"
    :aria-describedby="joinIds($attrs['aria-describedby'], supportText ? helperId : undefined)"
    :aria-disabled="disabled ? 'true' : undefined"
    :aria-readonly="readonly ? 'true' : undefined"
    :aria-required="required ? 'true' : undefined"
    :aria-invalid="error ? 'true' : undefined"
    @focusout="(e: FocusEvent) => focusLeaves(e, root) && emit('blur', e)"
  >
    <div v-if="label || $slots.label" :id="labelId" class="wk-radio-group__label"><slot name="label">{{ label }}</slot></div>
    <div class="wk-radio-group__items"><slot /></div>
    <div v-if="supportText" :id="helperId" class="wk-radio-group__helper">{{ supportText }}</div>
  </div>
</template>
