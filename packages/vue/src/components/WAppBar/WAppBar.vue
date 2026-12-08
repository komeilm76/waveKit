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
