<script setup lang="ts">
/**
 * WButton — the primary action primitive.
 *
 * - 6 variants × 6 colours × 5 sizes, round or square shape, icon-only mode
 * - Press feedback: spring scale + shape morph (corners tighten on press, M3 Expressive style)
 *   + touch-aware ripple. Hover state layer only on hover-capable devices (no sticky hover).
 * - Disabled uses `aria-disabled` so the control stays discoverable by keyboard/screen readers.
 * - Loading keeps the button width stable (no layout shift) and announces `aria-busy`.
 * - Small sizes get an invisible 48 px hit area (WCAG 2.5.8 target size).
 */
import { computed, ref, useAttrs } from 'vue'
import { useRipple } from '../../composables/useRipple.ts'
import WSpinner from '../WSpinner/WSpinner.vue'
import type { ButtonColor, ButtonSize, ButtonVariant } from './types.ts'

defineOptions({ name: 'WButton', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    variant?: ButtonVariant
    color?: ButtonColor
    size?: ButtonSize
    shape?: 'round' | 'square'
    /** Square/circular icon-only button. Requires `aria-label`. */
    icon?: boolean
    disabled?: boolean
    loading?: boolean
    /** Accessible text announced while loading. */
    loadingLabel?: string
    block?: boolean
    ripple?: boolean
    /** Renders an `<a>` when set. */
    href?: string
    type?: 'button' | 'submit' | 'reset'
    as?: string
  }>(),
  {
    variant: 'filled',
    color: 'primary',
    size: 'md',
    shape: 'round',
    loadingLabel: 'Loading',
    ripple: true,
    type: 'button',
    href: undefined,
    as: undefined,
  },
)

const emit = defineEmits<{ click: [event: MouseEvent] }>()
defineSlots<{ default?: () => unknown; leading?: () => unknown; trailing?: () => unknown }>()

const attrs = useAttrs()
const el = ref<HTMLElement | null>(null)
const pressed = ref(false)
const inactive = computed(() => props.disabled || props.loading)
const tag = computed(() => props.as ?? (props.href ? 'a' : 'button'))
const a11y = computed(() => {
  if (tag.value === 'button') return { type: props.type }
  if (tag.value === 'a') {
    const href = inactive.value ? undefined : props.href
    // A disabled link has no href, so restore focusability and keep link semantics.
    return href ? { href } : { role: 'link', tabindex: 0 }
  }
  return { role: 'button', tabindex: 0 }
})

if (import.meta.env?.DEV && props.icon && !attrs['aria-label'] && !attrs['aria-labelledby']) {
  console.warn('[wavekit] <WButton icon> needs an aria-label so screen-reader users know what it does.')
}

useRipple(el, { disabled: () => !props.ripple || inactive.value, centered: props.icon })

function onClick(e: MouseEvent) {
  if (inactive.value) {
    e.preventDefault()
    e.stopImmediatePropagation()
    return
  }
  emit('click', e)
}
function press(on: boolean) {
  pressed.value = on && !inactive.value
}
function onKeyDown(e: KeyboardEvent) {
  if (e.key === ' ' || e.key === 'Enter') press(true)
  // Native <a> doesn't activate on Space; make link-buttons behave like buttons.
  if (e.key === ' ' && tag.value !== 'button') e.preventDefault()
}
function onKeyUp(e: KeyboardEvent) {
  press(false)
  if (e.key === ' ' && tag.value !== 'button' && !inactive.value) (e.currentTarget as HTMLElement).click()
}

const spinnerSize = computed(() => ({ xs: 14, sm: 16, md: 18, lg: 20, xl: 24 })[props.size])
</script>

<template>
  <component
    :is="tag"
    ref="el"
    v-bind="{ ...a11y, ...attrs }"
    :class="[
      'wk-button',
      `wk-button--${variant}`,
      `wk-button--${color}`,
      `wk-button--${size}`,
      `wk-button--${shape}`,
      { 'wk-button--icon': icon, 'wk-button--block': block, 'wk-button--loading': loading },
    ]"
    :aria-disabled="inactive ? 'true' : undefined"
    :aria-busy="loading ? 'true' : undefined"
    :data-pressed="pressed ? '' : undefined"
    @click="onClick"
    @pointerdown="press(true)"
    @pointerup="press(false)"
    @pointerleave="press(false)"
    @pointercancel="press(false)"
    @keydown="onKeyDown"
    @keyup="onKeyUp"
    @blur="press(false)"
  >
    <span class="wk-button__content">
      <span v-if="$slots.leading" class="wk-button__icon"><slot name="leading" /></span>
      <span v-if="$slots.default" class="wk-button__label"><slot /></span>
      <span v-if="$slots.trailing" class="wk-button__icon"><slot name="trailing" /></span>
    </span>
    <Transition name="wk-button-spinner">
      <span v-if="loading" class="wk-button__spinner">
        <WSpinner :size="spinnerSize" :thickness="2.5" />
        <span class="wk-visually-hidden">{{ loadingLabel }}</span>
      </span>
    </Transition>
  </component>
</template>

<style>
@layer wavekit.components {
  .wk-button {
    /* Colour inputs (set per colour modifier) */
    --_c: var(--wk-color-primary);
    --_on: var(--wk-color-on-primary);
    --_container: var(--wk-color-primary-container);
    --_on-container: var(--wk-color-on-primary-container);
    /* Variant outputs */
    --_bg: var(--_c);
    --_fg: var(--_on);
    --_border: transparent;
    --_shadow: var(--wk-elevation-0);
    --_shadow-hover: var(--wk-elevation-1);
    /* Size outputs */
    --_h: 40px;
    --_px: 20px;
    --_gap: 8px;
    --_radius: var(--wk-radius-full);
    --_radius-pressed: var(--wk-radius-md);
    --_font-size: var(--wk-type-label-lg-size);

    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    vertical-align: middle;
    min-block-size: var(--_h);
    padding-inline: var(--_px);
    gap: var(--_gap);
    border: 1px solid var(--_border);
    border-radius: var(--_radius);
    background-color: var(--_bg);
    color: var(--_fg);
    box-shadow: var(--_shadow);
    font-family: var(--wk-font-sans);
    font-size: var(--_font-size);
    font-weight: var(--wk-type-label-lg-weight);
    letter-spacing: var(--wk-type-label-lg-tracking);
    line-height: 1;
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
    user-select: none;
    -webkit-user-select: none;
    touch-action: manipulation; /* removes the 300 ms double-tap delay */
    -webkit-tap-highlight-color: transparent;
    isolation: isolate;
    outline: none;
    transition:
      transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial),
      border-radius var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial),
      box-shadow var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects),
      background-color var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects),
      color var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects),
      border-color var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects);
  }

  /* State layer */
  .wk-button::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background-color: currentColor;
    opacity: 0;
    pointer-events: none;
    z-index: 0;
    transition: opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  /* Minimum touch target — invisible, centred, never smaller than 48 × 48. */
  .wk-button::after {
    content: '';
    position: absolute;
    inset-block: min(0px, calc((var(--_h) - var(--wk-target-min)) / 2));
    inset-inline: min(0px, calc((100% - var(--wk-target-min)) / 2));
  }
  @media (hover: hover) {
    .wk-button:hover:not([aria-disabled='true'])::before { opacity: var(--wk-state-hover); }
    .wk-button:hover:not([aria-disabled='true']) { box-shadow: var(--_shadow-hover); }
  }
  .wk-button:focus-visible::before { opacity: var(--wk-state-focus); }
  .wk-button:focus-visible {
    outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color);
    outline-offset: var(--wk-focus-ring-offset);
  }
  .wk-button[data-pressed] {
    transform: scale(0.96);
    border-radius: var(--_radius-pressed);
  }
  .wk-button[data-pressed]::before { opacity: var(--wk-state-pressed); }

  .wk-button__content {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    gap: var(--_gap);
    transition:
      opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects),
      transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial);
  }
  .wk-button__icon {
    display: inline-flex;
    inline-size: 1.25em;
    block-size: 1.25em;
    align-items: center;
    justify-content: center;
  }
  .wk-button__icon > :is(svg, img) { inline-size: 100%; block-size: 100%; }
  .wk-button--loading .wk-button__content { opacity: 0; transform: scale(0.9); }
  .wk-button__spinner {
    position: absolute;
    inset: 0;
    z-index: 1;
    display: grid;
    place-items: center;
  }
  .wk-button-spinner-enter-active,
  .wk-button-spinner-leave-active {
    transition:
      opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects),
      transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial);
  }
  .wk-button-spinner-enter-from,
  .wk-button-spinner-leave-to { opacity: 0; transform: scale(0.6); }

  /* Sizes */
  .wk-button--xs { --_h: 28px; --_px: 12px; --_gap: 4px; --_font-size: var(--wk-type-label-md-size); --_radius-pressed: var(--wk-radius-sm); }
  .wk-button--sm { --_h: 32px; --_px: 16px; --_gap: 6px; --_font-size: var(--wk-type-label-lg-size); --_radius-pressed: var(--wk-radius-sm); }
  .wk-button--md { --_h: 40px; --_px: 20px; }
  .wk-button--lg { --_h: 48px; --_px: 24px; --_font-size: var(--wk-type-title-md-size); --_radius-pressed: var(--wk-radius-lg); }
  .wk-button--xl { --_h: 56px; --_px: 28px; --_gap: 10px; --_font-size: var(--wk-type-title-lg-size); --_radius-pressed: var(--wk-radius-lg); }
  .wk-button--square { --_radius: var(--wk-radius-md); --_radius-pressed: var(--wk-radius-sm); }
  .wk-button--xl.wk-button--square,
  .wk-button--lg.wk-button--square { --_radius: var(--wk-radius-lg); }
  .wk-button--icon { padding-inline: 0; inline-size: var(--_h); }
  .wk-button--icon .wk-button__icon { inline-size: 50%; block-size: 50%; min-inline-size: 18px; min-block-size: 18px; }
  .wk-button--block { display: flex; inline-size: 100%; }

  /* Colours */
  .wk-button--secondary { --_c: var(--wk-color-secondary); --_on: var(--wk-color-on-secondary); --_container: var(--wk-color-secondary-container); --_on-container: var(--wk-color-on-secondary-container); }
  .wk-button--tertiary { --_c: var(--wk-color-tertiary); --_on: var(--wk-color-on-tertiary); --_container: var(--wk-color-tertiary-container); --_on-container: var(--wk-color-on-tertiary-container); }
  .wk-button--error { --_c: var(--wk-color-error); --_on: var(--wk-color-on-error); --_container: var(--wk-color-error-container); --_on-container: var(--wk-color-on-error-container); }
  .wk-button--success { --_c: var(--wk-color-success); --_on: var(--wk-color-on-success); --_container: var(--wk-color-success-container); --_on-container: var(--wk-color-on-success-container); }
  .wk-button--warning { --_c: var(--wk-color-warning); --_on: var(--wk-color-on-warning); --_container: var(--wk-color-warning-container); --_on-container: var(--wk-color-on-warning-container); }

  /* Variants */
  .wk-button--tonal { --_bg: var(--_container); --_fg: var(--_on-container); }
  .wk-button--outlined { --_bg: transparent; --_fg: var(--_c); --_border: var(--wk-color-outline-variant); --_shadow-hover: none; }
  .wk-button--text { --_bg: transparent; --_fg: var(--_c); --_shadow-hover: none; }
  .wk-button--text:not(.wk-button--icon) { --_px: 12px; }
  .wk-button--elevated { --_bg: var(--wk-color-surface-container-low); --_fg: var(--_c); --_shadow: var(--wk-elevation-1); --_shadow-hover: var(--wk-elevation-2); }
  .wk-button--glass {
    --_bg: color-mix(in oklab, var(--wk-color-surface) 35%, transparent);
    --_fg: var(--wk-color-on-surface);
    --_border: color-mix(in oklab, white 40%, transparent);
    --_shadow: inset 0 1px 0 0 rgb(255 255 255 / 0.45), inset 0 -1px 0 0 rgb(255 255 255 / 0.1), 0 4px 16px -4px rgb(0 0 0 / 0.2);
    --_shadow-hover: inset 0 1px 0 0 rgb(255 255 255 / 0.55), 0 8px 24px -6px rgb(0 0 0 / 0.25);
    backdrop-filter: blur(var(--wk-blur-sm)) saturate(180%);
    -webkit-backdrop-filter: blur(var(--wk-blur-sm)) saturate(180%);
  }

  /* Disabled: 38 % content, 12 % container, no elevation — still focusable. */
  .wk-button[aria-disabled='true']:not(.wk-button--loading) {
    cursor: not-allowed;
    box-shadow: none;
    color: color-mix(in oklab, var(--wk-color-on-surface) 38%, transparent);
    background-color: color-mix(in oklab, var(--wk-color-on-surface) 12%, transparent);
    border-color: transparent;
  }
  .wk-button--text[aria-disabled='true']:not(.wk-button--loading) { background-color: transparent; }
  .wk-button--outlined[aria-disabled='true']:not(.wk-button--loading) {
    background-color: transparent;
    border-color: color-mix(in oklab, var(--wk-color-on-surface) 12%, transparent);
  }
  .wk-button--loading { cursor: progress; }

  @media (prefers-reduced-motion: reduce) {
    .wk-button[data-pressed] { transform: none; }
  }
  [data-wk-reduced-motion='true'] .wk-button[data-pressed] { transform: none; }
}
</style>
