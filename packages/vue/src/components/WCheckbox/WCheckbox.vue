<script setup lang="ts">
/**
 * WCheckbox — uses a real (visually hidden) `<input type="checkbox">`, so forms, labels,
 * screen readers, autofill and browser validation all work natively. The visual box draws
 * its check mark with an animated SVG stroke and pops with a spatial spring.
 *
 * v-model accepts a boolean, or an array when `value` is set (checkbox groups).
 */
import { computed, ref, useId, watchEffect } from 'vue'
import { useRipple } from '../../composables/useRipple.ts'

defineOptions({ name: 'WCheckbox', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    value?: string | number
    indeterminate?: boolean
    disabled?: boolean
    error?: boolean
    name?: string
    required?: boolean
    id?: string
  }>(),
  { label: undefined, value: undefined, name: undefined, id: undefined },
)
const model = defineModel<boolean | Array<string | number>>({ default: false })
const emit = defineEmits<{ change: [value: boolean | Array<string | number>] }>()
defineSlots<{ default?: () => unknown }>()

const autoId = useId()
const inputId = computed(() => props.id ?? `wk-checkbox-${autoId}`)
const input = ref<HTMLInputElement | null>(null)
const halo = ref<HTMLElement | null>(null)
useRipple(halo, { centered: true, disabled: () => props.disabled })

const checked = computed(() =>
  Array.isArray(model.value) ? props.value !== undefined && model.value.includes(props.value) : Boolean(model.value),
)
watchEffect(
  () => {
    if (input.value) input.value.indeterminate = Boolean(props.indeterminate)
  },
  { flush: 'post' },
)

function onChange(e: Event) {
  const on = (e.target as HTMLInputElement).checked
  let next: boolean | Array<string | number>
  if (Array.isArray(model.value)) {
    const v = props.value as string | number
    next = on ? [...model.value.filter((x) => x !== v), v] : model.value.filter((x) => x !== v)
  } else {
    next = on
  }
  model.value = next
  emit('change', next)
}
</script>

<template>
  <label
    :class="[
      'wk-checkbox',
      { 'wk-checkbox--checked': checked || indeterminate, 'wk-checkbox--disabled': disabled, 'wk-checkbox--error': error },
      $attrs.class,
    ]"
    :style="($attrs.style as any)"
    :for="inputId"
  >
    <span ref="halo" class="wk-checkbox__control">
      <input
        :id="inputId"
        ref="input"
        v-bind="{ ...$attrs, class: undefined, style: undefined }"
        class="wk-checkbox__input"
        type="checkbox"
        :checked="checked"
        :disabled="disabled"
        :name="name"
        :value="value"
        :required="required"
        :aria-invalid="error ? 'true' : undefined"
        @change="onChange"
      />
      <span class="wk-checkbox__box" aria-hidden="true">
        <svg viewBox="0 0 24 24" focusable="false">
          <path v-if="indeterminate" class="wk-checkbox__mark" d="M6 12h12" pathLength="1" />
          <path v-else class="wk-checkbox__mark" d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" />
        </svg>
      </span>
    </span>
    <span v-if="label || $slots.default" class="wk-checkbox__label"><slot>{{ label }}</slot></span>
  </label>
</template>

<style>
@layer wavekit.components {
  .wk-checkbox {
    --_c: var(--wk-color-primary);
    --_on: var(--wk-color-on-primary);
    display: inline-flex;
    align-items: center;
    gap: 4px;
    cursor: pointer;
    font-family: var(--wk-font-sans);
    font-size: var(--wk-type-body-lg-size);
    color: var(--wk-color-on-surface);
    -webkit-tap-highlight-color: transparent;
  }
  .wk-checkbox--error { --_c: var(--wk-color-error); --_on: var(--wk-color-on-error); }
  .wk-checkbox__control {
    position: relative;
    display: grid;
    place-items: center;
    inline-size: var(--wk-target-min);
    block-size: var(--wk-target-min);
    border-radius: 50%;
    color: var(--_c);
    flex: none;
  }
  .wk-checkbox__control::before {
    content: '';
    position: absolute;
    inset: 4px;
    border-radius: 50%;
    background-color: currentColor;
    opacity: 0;
    transition: opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  @media (hover: hover) {
    .wk-checkbox:not(.wk-checkbox--disabled):hover .wk-checkbox__control::before { opacity: var(--wk-state-hover); }
  }
  .wk-checkbox__input {
    position: absolute;
    inset: 0;
    margin: 0;
    opacity: 0;
    cursor: inherit;
    z-index: 1;
  }
  .wk-checkbox__box {
    position: relative;
    display: grid;
    place-items: center;
    inline-size: 18px;
    block-size: 18px;
    border: 2px solid var(--wk-color-on-surface-variant);
    border-radius: 4px;
    background-color: transparent;
    transition:
      background-color var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects),
      border-color var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects),
      transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial);
  }
  .wk-checkbox--error .wk-checkbox__box { border-color: var(--wk-color-error); }
  .wk-checkbox__box svg { inline-size: 18px; block-size: 18px; overflow: visible; }
  .wk-checkbox__mark {
    fill: none;
    stroke: var(--_on);
    stroke-width: 3;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-dasharray: 1;
    stroke-dashoffset: 1;
    transition: stroke-dashoffset var(--wk-duration-short4) var(--wk-ease-emphasized-decelerate);
  }
  .wk-checkbox--checked .wk-checkbox__box { background-color: var(--_c); border-color: var(--_c); }
  .wk-checkbox--checked .wk-checkbox__mark { stroke-dashoffset: 0; transition-delay: 50ms; }
  .wk-checkbox__input:active + .wk-checkbox__box { transform: scale(0.85); }
  .wk-checkbox__input:focus-visible + .wk-checkbox__box {
    outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color);
    outline-offset: var(--wk-focus-ring-offset);
  }
  .wk-checkbox--disabled { cursor: not-allowed; color: color-mix(in oklab, var(--wk-color-on-surface) 38%, transparent); }
  .wk-checkbox--disabled .wk-checkbox__box { opacity: 0.38; }
  @media (prefers-reduced-motion: reduce) {
    .wk-checkbox__mark { transition-duration: 0ms; }
    .wk-checkbox__input:active + .wk-checkbox__box { transform: none; }
  }
}
</style>
