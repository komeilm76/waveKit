<script setup lang="ts">
/**
 * WScrollProgress — reading-progress bar. Uses a native scroll-driven animation
 * (`animation-timeline: scroll()`, runs on the compositor, zero JS) where supported and a
 * rAF-coalesced JS fallback elsewhere. Decorative, so hidden from assistive tech.
 */
import { supportsScrollTimeline } from '@wavekit/core'
import { computed, ref } from 'vue'
import { useScrollProgress } from '../../composables/useScrollProgress.ts'

defineOptions({ name: 'WScrollProgress' })

const props = withDefaults(
  defineProps<{
    /** Scroll container to track; default the page. */
    container?: HTMLElement | null
    fixed?: boolean
    thickness?: number
    color?: 'primary' | 'secondary' | 'tertiary'
  }>(),
  { container: null, fixed: false, thickness: 4, color: 'primary' },
)
const native = ref(!props.container && supportsScrollTimeline())
const progress = useScrollProgress({ container: () => props.container })
const style = computed(() => (native.value ? undefined : { transform: `scaleX(${progress.value})` }))
</script>

<template>
  <div
    :class="['wk-scroll-progress', `wk-scroll-progress--${color}`, { 'wk-scroll-progress--fixed': fixed, 'wk-scroll-progress--native': native }]"
    :style="{ '--_h': `${thickness}px` }"
    aria-hidden="true"
  >
    <div class="wk-scroll-progress__bar" :style="style" />
  </div>
</template>

<style>
@layer wavekit.components {
  .wk-scroll-progress { block-size: var(--_h); inline-size: 100%; overflow: hidden; pointer-events: none; }
  .wk-scroll-progress--fixed { position: fixed; inset-block-start: 0; inset-inline: 0; z-index: var(--wk-z-toast); }
  .wk-scroll-progress__bar {
    block-size: 100%;
    background-color: var(--wk-color-primary);
    border-start-end-radius: var(--wk-radius-full);
    border-end-end-radius: var(--wk-radius-full);
    transform-origin: 0 50%;
    transform: scaleX(0);
  }
  .wk-scroll-progress__bar:dir(rtl) { transform-origin: 100% 50%; }
  .wk-scroll-progress--secondary .wk-scroll-progress__bar { background-color: var(--wk-color-secondary); }
  .wk-scroll-progress--tertiary .wk-scroll-progress__bar { background-color: var(--wk-color-tertiary); }
  @supports (animation-timeline: scroll()) {
    .wk-scroll-progress--native .wk-scroll-progress__bar { animation: wk-scroll-progress-grow linear both; animation-timeline: scroll(root block); }
  }
  @keyframes wk-scroll-progress-grow { to { transform: scaleX(1); } }
}
</style>
