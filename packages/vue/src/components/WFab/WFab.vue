<script setup lang="ts">
/**
 * WFab — floating action button (M3 Expressive sizes: 56 / 80 / 96 px) and extended FAB.
 *
 *  - `label` makes it an **extended FAB**; `extended=false` (or `collapseOnScroll`) folds the
 *    label away. The width animates with a grid `0fr → 1fr` track on a spatial spring, so
 *    the icon stays put and the label *unrolls* — no measuring, no layout jank.
 *  - `visible` toggles with a scale + rotate spring (enter) / quick accelerate (exit).
 *  - Press: corners tighten and it settles slightly (lowered elevation), ripple from the
 *    touch point; hover raises it on hover-capable devices only.
 *  - `fixed`: bottom-end corner, clear of the home indicator (`safe-area-inset-*`) and of a
 *    bottom navigation bar via `--wk-fab-offset`.
 *  - Collapsed extended FABs keep the label as the accessible name.
 */
import { computed, ref, useAttrs } from 'vue'
import { useRipple } from '../../composables/useRipple.ts'
import { useScrollBehavior, type ScrollTarget } from '../../composables/useScrollBehavior.ts'

defineOptions({ name: 'WFab', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    /** SVG markup for the icon (trusted strings only); or use the `icon` slot. */
    icon?: string
    size?: 'sm' | 'md' | 'lg' | 'xl'
    color?: 'primary-container' | 'secondary-container' | 'tertiary-container' | 'primary' | 'secondary' | 'tertiary' | 'surface'
    /** Extended FAB shows its label (default true when a label is given). */
    extended?: boolean
    /** Collapse the extended FAB to an icon while scrolling down. */
    collapseOnScroll?: boolean
    scrollTarget?: ScrollTarget
    visible?: boolean
    fixed?: boolean
    /** Flat (no shadow) — e.g. when placed on a surface like a rail. */
    lowered?: boolean
    disabled?: boolean
    href?: string
  }>(),
  {
    label: undefined,
    icon: undefined,
    size: 'md',
    color: 'primary-container',
    extended: true,
    scrollTarget: undefined,
    visible: true,
    href: undefined,
  },
)
const emit = defineEmits<{ click: [e: MouseEvent] }>()
defineSlots<{ icon?: () => unknown }>()

const attrs = useAttrs()
const el = ref<HTMLElement | null>(null)
const pressed = ref(false)
useRipple(el, { disabled: () => Boolean(props.disabled) })
const scroll = props.collapseOnScroll ? useScrollBehavior(() => props.scrollTarget) : null
const showLabel = computed(() => Boolean(props.label) && props.extended && !(scroll?.value.hidden ?? false))
// A collapsed extended FAB keeps its label as the accessible name; otherwise pass through.
const ariaLabel = computed(() => (props.label && !showLabel.value ? props.label : (attrs['aria-label'] as string | undefined)))

function onClick(e: MouseEvent) {
  if (props.disabled) {
    e.preventDefault()
    return
  }
  emit('click', e)
}
</script>

<template>
  <Transition name="wk-fab">
    <component
      :is="href && !disabled ? 'a' : 'button'"
      v-if="visible"
      ref="el"
      v-bind="$attrs"
      :href="href && !disabled ? href : undefined"
      :type="href ? undefined : 'button'"
      :class="[
        'wk-fab',
        `wk-fab--${size}`,
        `wk-fab--${color}`,
        { 'wk-fab--extended': label, 'wk-fab--collapsed': label && !showLabel, 'wk-fab--fixed': fixed, 'wk-fab--lowered': lowered },
      ]"
      :aria-label="ariaLabel"
      :aria-disabled="disabled ? 'true' : undefined"
      :data-pressed="pressed ? '' : undefined"
      @click="onClick"
      @pointerdown="pressed = !disabled"
      @pointerup="pressed = false"
      @pointerleave="pressed = false"
      @pointercancel="pressed = false"
    >
      <span class="wk-fab__icon" aria-hidden="true">
        <slot name="icon"><span v-if="icon" class="wk-fab__svg" v-html="icon" /></slot>
      </span>
      <span v-if="label" class="wk-fab__label-track" :aria-hidden="showLabel ? undefined : 'true'">
        <span class="wk-fab__label">{{ label }}</span>
      </span>
    </component>
  </Transition>
</template>

<style>
@layer wavekit.components {
  .wk-fab {
    --_size: 56px;
    --_icon: 24px;
    --_radius: var(--wk-radius-lg);
    --_radius-pressed: var(--wk-radius-md);
    --_bg: var(--wk-color-primary-container);
    --_fg: var(--wk-color-on-primary-container);
    position: relative;
    display: inline-grid;
    grid-template-columns: var(--_size) 0fr;
    align-items: center;
    box-sizing: border-box;
    block-size: var(--_size);
    min-inline-size: var(--_size);
    padding: 0;
    border: 0;
    border-radius: var(--_radius);
    background-color: var(--_bg);
    color: var(--_fg);
    box-shadow: var(--wk-elevation-3);
    font-family: var(--wk-font-sans);
    font-size: var(--wk-type-label-lg-size);
    font-weight: 500;
    text-decoration: none;
    cursor: pointer;
    overflow: hidden;
    isolation: isolate;
    outline: none;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
    user-select: none;
    transition:
      grid-template-columns var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial),
      padding var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial),
      border-radius var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial),
      transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial),
      box-shadow var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects),
      background-color var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects);
  }
  .wk-fab::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    border-radius: inherit;
    background-color: currentColor;
    opacity: 0;
    transition: opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  @media (hover: hover) {
    .wk-fab:not([aria-disabled='true']):hover { box-shadow: var(--wk-elevation-4); }
    .wk-fab:not([aria-disabled='true']):hover::before { opacity: var(--wk-state-hover); }
  }
  .wk-fab:focus-visible { outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color); outline-offset: var(--wk-focus-ring-offset); }
  .wk-fab:focus-visible::before { opacity: var(--wk-state-focus); }
  .wk-fab[data-pressed] { border-radius: var(--_radius-pressed); transform: scale(0.96); box-shadow: var(--wk-elevation-3); }
  .wk-fab[data-pressed]::before { opacity: var(--wk-state-pressed); }
  .wk-fab--lowered, .wk-fab--lowered[data-pressed] { box-shadow: var(--wk-elevation-1); }
  .wk-fab[aria-disabled='true'] {
    cursor: not-allowed;
    box-shadow: none;
    background-color: color-mix(in oklab, var(--wk-color-on-surface) 12%, transparent);
    color: color-mix(in oklab, var(--wk-color-on-surface) 38%, transparent);
  }

  .wk-fab__icon { display: grid; place-items: center; inline-size: var(--_size); block-size: var(--_size); }
  .wk-fab__svg, .wk-fab__icon > svg { display: inline-flex; inline-size: var(--_icon); block-size: var(--_icon); }
  .wk-fab__svg > svg { inline-size: 100%; block-size: 100%; fill: currentColor; }
  .wk-fab__label-track { min-inline-size: 0; overflow: hidden; }
  .wk-fab__label {
    display: block;
    padding-inline-end: calc(var(--_size) * 0.36);
    white-space: nowrap;
    transition: opacity var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects);
  }
  /* Extended: icon column shrinks to the icon plus padding; label unrolls. */
  .wk-fab--extended { grid-template-columns: calc(var(--_size) * 0.82) 1fr; padding-inline-start: calc(var(--_size) * 0.07); }
  .wk-fab--extended .wk-fab__icon { inline-size: auto; }
  .wk-fab--collapsed { grid-template-columns: var(--_size) 0fr; padding-inline-start: 0; }
  .wk-fab--collapsed .wk-fab__label { opacity: 0; }

  /* Sizes: small 40, FAB 56, medium 80, large 96 */
  .wk-fab--sm { --_size: 40px; --_radius: var(--wk-radius-md); --_radius-pressed: var(--wk-radius-sm); }
  .wk-fab--lg { --_size: 80px; --_icon: 28px; --_radius: var(--wk-radius-xl); --_radius-pressed: var(--wk-radius-lg); font-size: var(--wk-type-title-md-size); }
  .wk-fab--xl { --_size: 96px; --_icon: 36px; --_radius: var(--wk-radius-xl); --_radius-pressed: var(--wk-radius-lg); font-size: var(--wk-type-title-lg-size); }
  .wk-fab--sm::after {
    content: '';
    position: absolute;
    inset: -4px;
  }

  /* Colours */
  .wk-fab--secondary-container { --_bg: var(--wk-color-secondary-container); --_fg: var(--wk-color-on-secondary-container); }
  .wk-fab--tertiary-container { --_bg: var(--wk-color-tertiary-container); --_fg: var(--wk-color-on-tertiary-container); }
  .wk-fab--primary { --_bg: var(--wk-color-primary); --_fg: var(--wk-color-on-primary); }
  .wk-fab--secondary { --_bg: var(--wk-color-secondary); --_fg: var(--wk-color-on-secondary); }
  .wk-fab--tertiary { --_bg: var(--wk-color-tertiary); --_fg: var(--wk-color-on-tertiary); }
  .wk-fab--surface { --_bg: var(--wk-color-surface-container-high); --_fg: var(--wk-color-primary); }

  .wk-fab--fixed {
    position: fixed;
    z-index: var(--wk-z-sticky);
    inset-inline-end: max(16px, env(safe-area-inset-right, 0px));
    inset-block-end: calc(16px + env(safe-area-inset-bottom, 0px) + var(--wk-fab-offset, 0px));
  }

  /* visible toggle */
  .wk-fab-enter-active { transition: transform var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial), opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects); }
  .wk-fab-leave-active { transition: transform var(--wk-duration-short4) var(--wk-ease-emphasized-accelerate), opacity var(--wk-duration-short4) linear; }
  .wk-fab-enter-from, .wk-fab-leave-to { transform: scale(0.4) rotate(-45deg); opacity: 0; }
  @media (prefers-reduced-motion: reduce) {
    .wk-fab-enter-from, .wk-fab-leave-to { transform: none; }
    .wk-fab[data-pressed] { transform: none; }
  }
}
</style>
