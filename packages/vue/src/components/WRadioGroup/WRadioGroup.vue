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
import { computed, provide, toRef, useId } from 'vue'
import { RADIO_GROUP_KEY, type RadioValue } from './context.ts'

defineOptions({ name: 'WRadioGroup' })

const props = withDefaults(
  defineProps<{
    label?: string
    name?: string
    orientation?: 'vertical' | 'horizontal'
    disabled?: boolean
    error?: boolean
    helper?: string
    required?: boolean
  }>(),
  { orientation: 'vertical', label: undefined, name: undefined, helper: undefined },
)
const model = defineModel<RadioValue | null>({ default: null })
const emit = defineEmits<{ change: [value: RadioValue] }>()
defineSlots<{ default?: () => unknown; label?: () => unknown }>()

const uid = useId()
const labelId = `wk-radio-group-label-${uid}`
const helperId = `wk-radio-group-helper-${uid}`
const name = computed(() => props.name ?? `wk-radio-${uid}`)

provide(RADIO_GROUP_KEY, {
  name,
  model,
  disabled: toRef(props, 'disabled'),
  error: toRef(props, 'error'),
  select(value) {
    model.value = value
    emit('change', value)
  },
})
</script>

<template>
  <div
    role="radiogroup"
    :class="['wk-radio-group', `wk-radio-group--${orientation}`, { 'wk-radio-group--error': error }]"
    :aria-labelledby="label || $slots.label ? labelId : undefined"
    :aria-describedby="helper ? helperId : undefined"
    :aria-disabled="disabled ? 'true' : undefined"
    :aria-required="required ? 'true' : undefined"
    :aria-invalid="error ? 'true' : undefined"
  >
    <div v-if="label || $slots.label" :id="labelId" class="wk-radio-group__label"><slot name="label">{{ label }}</slot></div>
    <div class="wk-radio-group__items"><slot /></div>
    <div v-if="helper" :id="helperId" class="wk-radio-group__helper">{{ helper }}</div>
  </div>
</template>

<style>
@layer wavekit.components {
  .wk-radio-group { display: flex; flex-direction: column; gap: 4px; font-family: var(--wk-font-sans); }
  .wk-radio-group__label { color: var(--wk-color-on-surface-variant); font-size: var(--wk-type-title-sm-size); font-weight: 500; }
  .wk-radio-group__items { display: flex; flex-direction: column; }
  .wk-radio-group--horizontal .wk-radio-group__items { flex-direction: row; flex-wrap: wrap; column-gap: 16px; }
  .wk-radio-group__helper { padding-inline-start: 12px; color: var(--wk-color-on-surface-variant); font-size: var(--wk-type-body-sm-size); }
  .wk-radio-group--error .wk-radio-group__helper { color: var(--wk-color-error); }
}
</style>
