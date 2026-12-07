<script setup lang="ts">
/**
 * WAppBar — M3 top app bar: `small`, `center`, `medium`, `large`.
 *
 * Scroll behaviour (`scroll`):
 *  - `elevate` (default): flat at the top; tonal surface + shadow once content scrolls under.
 *  - `hide`: slides away while scrolling down, comes back on the first deliberate scroll up
 *    (direction-change aware, so it never flickers) — more room for content on phones.
 *  - `collapse` (medium / large): the big headline shrinks into the small bar as you scroll,
 *    driven by a 0→1 progress variable (no JS animation, just CSS reading `--_p`).
 *
 * Slots: `leading` (navigation icon), `title`, `actions` (trailing icon buttons), `bottom`
 * (tabs / search). Respects the top safe-area inset (notches) when `fixed` / `sticky`.
 */
import { computed } from 'vue'
import { useScrollBehavior, type ScrollTarget } from '../../composables/useScrollBehavior.ts'

defineOptions({ name: 'WAppBar' })

const props = withDefaults(
  defineProps<{
    title?: string
    variant?: 'small' | 'center' | 'medium' | 'large'
    scroll?: 'none' | 'elevate' | 'hide' | 'collapse'
    /** Scroll container to observe (element, selector) — defaults to the window. */
    scrollTarget?: ScrollTarget
    position?: 'sticky' | 'fixed' | 'static'
    titleTag?: string
  }>(),
  { title: undefined, variant: 'small', scroll: 'elevate', scrollTarget: undefined, position: 'sticky', titleTag: 'h1' },
)
defineSlots<{ leading?: () => unknown; title?: () => unknown; actions?: () => unknown; bottom?: () => unknown }>()

const tall = computed(() => props.variant === 'medium' || props.variant === 'large')
const headlineHeight = computed(() => (props.variant === 'large' ? 88 : props.variant === 'medium' ? 48 : 0))
const state = useScrollBehavior(() => props.scrollTarget, { collapseRange: headlineHeight.value || 1, threshold: 24, topZone: 64 })

const hidden = computed(() => props.scroll === 'hide' && state.value.hidden)
const elevated = computed(() => props.scroll !== 'none' && state.value.elevated)
const progress = computed(() => (tall.value && props.scroll === 'collapse' ? state.value.progress : 0))
</script>

<template>
  <header
    :class="[
      'wk-app-bar',
      `wk-app-bar--${variant}`,
      `wk-app-bar--${position}`,
      { 'wk-app-bar--elevated': elevated, 'wk-app-bar--hidden': hidden, 'wk-app-bar--collapsed': progress >= 1 },
    ]"
    :style="{ '--_p': String(progress), '--_hh': `${headlineHeight}px` }"
  >
    <div class="wk-app-bar__row">
      <div v-if="$slots.leading" class="wk-app-bar__leading"><slot name="leading" /></div>
      <component :is="tall ? 'div' : titleTag" class="wk-app-bar__title" :aria-hidden="tall && progress < 1 ? 'true' : undefined">
        <slot name="title">{{ title }}</slot>
      </component>
      <div v-if="$slots.actions" class="wk-app-bar__actions"><slot name="actions" /></div>
    </div>
    <div v-if="tall" class="wk-app-bar__headline">
      <component :is="titleTag" class="wk-app-bar__headline-text"><slot name="title">{{ title }}</slot></component>
    </div>
    <div v-if="$slots.bottom" class="wk-app-bar__bottom"><slot name="bottom" /></div>
  </header>
</template>

<style>
@layer wavekit.components {
  .wk-app-bar {
    z-index: var(--wk-z-sticky);
    box-sizing: border-box;
    inline-size: 100%;
    padding-block-start: env(safe-area-inset-top, 0px);
    background-color: var(--wk-color-surface);
    color: var(--wk-color-on-surface);
    font-family: var(--wk-font-sans);
    transition:
      background-color var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects),
      box-shadow var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects),
      transform var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial);
  }
  .wk-app-bar--sticky { position: sticky; inset-block-start: 0; }
  .wk-app-bar--fixed { position: fixed; inset-block-start: 0; inset-inline: 0; }
  .wk-app-bar--elevated { background-color: var(--wk-color-surface-container); box-shadow: var(--wk-elevation-2); }
  .wk-app-bar--hidden { transform: translate3d(0, -100%, 0); box-shadow: none; }
  .wk-app-bar__row {
    display: flex;
    align-items: center;
    gap: 4px;
    block-size: 64px;
    padding-inline: 4px;
  }
  .wk-app-bar__leading, .wk-app-bar__actions { display: flex; align-items: center; flex: none; }
  .wk-app-bar__actions { margin-inline-start: auto; gap: 0; }
  .wk-app-bar__title {
    flex: 1;
    min-inline-size: 0;
    margin: 0;
    padding-inline: 12px;
    overflow: hidden;
    font-size: var(--wk-type-title-lg-size);
    font-weight: 400;
    line-height: var(--wk-type-title-lg-line-height);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .wk-app-bar--center .wk-app-bar__title { text-align: center; }
  .wk-app-bar--center .wk-app-bar__row { display: grid; grid-template-columns: 1fr auto 1fr; }
  .wk-app-bar--center .wk-app-bar__actions { justify-self: end; }
  /* medium / large: inline title fades in as the headline collapses */
  .wk-app-bar--medium .wk-app-bar__row .wk-app-bar__title,
  .wk-app-bar--large .wk-app-bar__row .wk-app-bar__title {
    opacity: clamp(0, calc((var(--_p) - 0.6) * 2.5), 1);
    transform: translate3d(0, calc((1 - var(--_p)) * 8px), 0);
  }
  .wk-app-bar__headline {
    display: flex;
    align-items: flex-end;
    box-sizing: border-box;
    block-size: calc(var(--_hh) * (1 - var(--_p)));
    padding-inline: 16px;
    padding-block-end: calc(12px * (1 - var(--_p)));
    overflow: hidden;
  }
  .wk-app-bar__headline-text {
    margin: 0;
    font-size: var(--wk-type-headline-sm-size);
    font-weight: 400;
    line-height: 1.2;
    opacity: calc(1 - var(--_p) * 1.6);
    transform-origin: left bottom;
    transform: scale(calc(1 - var(--_p) * 0.15));
    white-space: nowrap;
  }
  .wk-app-bar__headline-text:dir(rtl) { transform-origin: right bottom; }
  .wk-app-bar--large .wk-app-bar__headline-text { font-size: var(--wk-type-headline-md-size); padding-block-end: 8px; }
  /* Reduced motion: still hides (that's about space, not decoration) — just without sliding. */
  @media (prefers-reduced-motion: reduce) { .wk-app-bar { transition-property: background-color, box-shadow; } }
  [data-wk-reduced-motion='true'] .wk-app-bar { transition-property: background-color, box-shadow; }
}
</style>
