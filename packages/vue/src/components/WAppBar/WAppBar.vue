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
 * M3 Expressive: `subtitle` on every variant; medium / large are *flexible* — `title-lines="2"` lets a
 * long headline wrap to two lines (the bar grows, and still collapses into the small bar).
 *
 * Slots: `leading` (navigation icon), `title`, `subtitle`, `actions` (trailing icon buttons), `bottom`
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
    subtitle?: string
    /** Medium / large (flexible): let the headline wrap to two lines. */
    titleLines?: 1 | 2
  }>(),
  { title: undefined, variant: 'small', scroll: 'elevate', scrollTarget: undefined, position: 'sticky', titleTag: 'h1', subtitle: undefined, titleLines: 1 },
)
const slots = defineSlots<{ leading?: () => unknown; title?: () => unknown; subtitle?: () => unknown; actions?: () => unknown; bottom?: () => unknown }>()

const tall = computed(() => props.variant === 'medium' || props.variant === 'large')
const hasSubtitle = computed(() => Boolean(props.subtitle || slots.subtitle))
/** Expanded headline area: one headline line, plus a second line and/or the subtitle when present. */
const headlineHeight = computed(() => {
  if (!tall.value) return 0
  const large = props.variant === 'large'
  return (large ? 88 : 48) + (props.titleLines === 2 ? (large ? 34 : 30) : 0) + (hasSubtitle.value ? (large ? 24 : 20) : 0)
})
const state = useScrollBehavior(() => props.scrollTarget, {
  // Read on every scroll frame, so a growing headline (subtitle, second line) collapses fully.
  get collapseRange() {
    return headlineHeight.value || 1
  },
  threshold: 24,
  topZone: 64,
})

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
      {
        'wk-app-bar--elevated': elevated,
        'wk-app-bar--hidden': hidden,
        'wk-app-bar--collapsed': progress >= 1,
        'wk-app-bar--two-line': tall && titleLines === 2,
        'wk-app-bar--subtitled': hasSubtitle,
      },
    ]"
    :style="{ '--_p': String(progress), '--_hh': `${headlineHeight}px` }"
  >
    <div class="wk-app-bar__row">
      <div v-if="$slots.leading" class="wk-app-bar__leading"><slot name="leading" /></div>
      <div class="wk-app-bar__titles" :aria-hidden="tall && progress < 1 ? 'true' : undefined">
        <component :is="tall ? 'div' : titleTag" class="wk-app-bar__title"><slot name="title">{{ title }}</slot></component>
        <p v-if="hasSubtitle" class="wk-app-bar__subtitle"><slot name="subtitle">{{ subtitle }}</slot></p>
      </div>
      <div v-if="$slots.actions" class="wk-app-bar__actions"><slot name="actions" /></div>
    </div>
    <div v-if="tall" class="wk-app-bar__headline">
      <component :is="titleTag" class="wk-app-bar__headline-text"><slot name="title">{{ title }}</slot></component>
      <p v-if="hasSubtitle" class="wk-app-bar__headline-subtitle"><slot name="subtitle">{{ subtitle }}</slot></p>
    </div>
    <div v-if="$slots.bottom" class="wk-app-bar__bottom"><slot name="bottom" /></div>
  </header>
</template>
