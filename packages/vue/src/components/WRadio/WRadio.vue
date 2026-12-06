<script setup lang="ts">
/**
 * WRadio — a real `<input type="radio">` (visually hidden) with an animated dot.
 *
 * Inside WRadioGroup it takes name / checked / disabled from the group. Standalone it works
 * with its own v-model (checked when `model === value`). The inner dot scales in with a
 * fast spatial spring (slight overshoot in the expressive scheme); the outer ring changes
 * colour with an effects spring. 48 px touch target on every device.
 */
import { computed, inject, ref, useId } from 'vue'
import { useRipple } from '../../composables/useRipple.ts'
import { RADIO_GROUP_KEY, type RadioValue } from '../WRadioGroup/context.ts'

defineOptions({ name: 'WRadio', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    value: RadioValue
    label?: string
    /** Secondary line under the label. */
    description?: string
    disabled?: boolean
    name?: string
    id?: string
  }>(),
  { label: undefined, description: undefined, name: undefined, id: undefined },
)
const model = defineModel<RadioValue | null>({ default: null })
const emit = defineEmits<{ change: [value: RadioValue] }>()
defineSlots<{ default?: () => unknown }>()

const group = inject(RADIO_GROUP_KEY, null)
const autoId = useId()
const inputId = computed(() => props.id ?? `wk-radio-${autoId}`)
const descId = `wk-radio-desc-${autoId}`
const halo = ref<HTMLElement | null>(null)
const isDisabled = computed(() => props.disabled || Boolean(group?.disabled.value))
useRipple(halo, { centered: true, disabled: () => isDisabled.value })

const checked = computed(() => (group ? group.model.value === props.value : model.value === props.value))
const error = computed(() => Boolean(group?.error.value))

function onChange() {
  if (group) group.select(props.value)
  else model.value = props.value
  emit('change', props.value)
}
</script>

<template>
  <label
    :class="[
      'wk-radio',
      { 'wk-radio--checked': checked, 'wk-radio--disabled': isDisabled, 'wk-radio--error': error },
      $attrs.class,
    ]"
    :style="($attrs.style as any)"
    :for="inputId"
  >
    <span ref="halo" class="wk-radio__control">
      <input
        :id="inputId"
        v-bind="{ ...$attrs, class: undefined, style: undefined }"
        class="wk-radio__input"
        type="radio"
        :name="group?.name.value ?? name"
        :value="String(value)"
        :checked="checked"
        :disabled="isDisabled"
        :aria-describedby="description ? descId : undefined"
        @change="onChange"
      />
      <span class="wk-radio__ring" aria-hidden="true"><span class="wk-radio__dot" /></span>
    </span>
    <span v-if="label || description || $slots.default" class="wk-radio__text">
      <span class="wk-radio__label"><slot>{{ label }}</slot></span>
      <span v-if="description" :id="descId" class="wk-radio__desc">{{ description }}</span>
    </span>
  </label>
</template>

<style>
@layer wavekit.components {
  .wk-radio {
    --_c: var(--wk-color-primary);
    display: inline-flex;
    align-items: center;
    gap: 4px;
    cursor: pointer;
    font-family: var(--wk-font-sans);
    font-size: var(--wk-type-body-lg-size);
    color: var(--wk-color-on-surface);
    -webkit-tap-highlight-color: transparent;
  }
  .wk-radio--error { --_c: var(--wk-color-error); }
  .wk-radio__control {
    position: relative;
    display: grid;
    place-items: center;
    inline-size: var(--wk-target-min);
    block-size: var(--wk-target-min);
    border-radius: 50%;
    color: var(--_c);
    flex: none;
  }
  .wk-radio__control::before {
    content: '';
    position: absolute;
    inset: 4px;
    border-radius: 50%;
    background-color: currentColor;
    opacity: 0;
    transition: opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  @media (hover: hover) {
    .wk-radio:not(.wk-radio--disabled):hover .wk-radio__control::before { opacity: var(--wk-state-hover); }
  }
  .wk-radio__input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: inherit; z-index: 1; }
  .wk-radio__input:focus-visible ~ .wk-radio__ring { outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color); outline-offset: 10px; }
  .wk-radio__ring {
    display: grid;
    place-items: center;
    inline-size: 20px;
    block-size: 20px;
    box-sizing: border-box;
    border: 2px solid var(--wk-color-on-surface-variant);
    border-radius: 50%;
    transition: border-color var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  .wk-radio--error .wk-radio__ring, .wk-radio--checked .wk-radio__ring { border-color: var(--_c); }
  .wk-radio__dot {
    inline-size: 10px;
    block-size: 10px;
    border-radius: 50%;
    background-color: var(--_c);
    transform: scale(0);
    transition: transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial);
  }
  .wk-radio--checked .wk-radio__dot { transform: scale(1); }
  .wk-radio:not(.wk-radio--disabled):active .wk-radio__dot { transform: scale(0.6); }
  .wk-radio__text { display: flex; flex-direction: column; padding-inline-end: 8px; }
  .wk-radio__desc { color: var(--wk-color-on-surface-variant); font-size: var(--wk-type-body-sm-size); }
  .wk-radio--disabled { cursor: not-allowed; color: color-mix(in oklab, var(--wk-color-on-surface) 38%, transparent); }
  .wk-radio--disabled .wk-radio__ring { border-color: color-mix(in oklab, var(--wk-color-on-surface) 38%, transparent); }
  .wk-radio--disabled .wk-radio__dot { background-color: color-mix(in oklab, var(--wk-color-on-surface) 38%, transparent); }
}
</style>
