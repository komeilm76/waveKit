<script setup lang="ts">
/** Indeterminate circular progress. Decorative by default inside buttons; labelled when standalone. */
import { computed } from 'vue'

defineOptions({ name: 'WSpinner' })

const props = withDefaults(defineProps<{ size?: number | string; thickness?: number; label?: string }>(), {
  size: 24,
  thickness: 3,
  label: undefined,
})
const px = computed(() => (typeof props.size === 'number' ? `${props.size}px` : props.size))
</script>

<template>
  <span
    class="wk-spinner"
    :style="{ '--wk-spinner-size': px, '--wk-spinner-thickness': thickness }"
    :role="label ? 'progressbar' : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : 'true'"
  >
    <svg viewBox="0 0 48 48" focusable="false">
      <circle cx="24" cy="24" r="20" fill="none" :stroke-width="thickness * 2" />
    </svg>
  </span>
</template>

<style>
@layer wavekit.components {
  .wk-spinner {
    display: inline-block;
    inline-size: var(--wk-spinner-size);
    block-size: var(--wk-spinner-size);
    color: inherit;
    animation: wk-spinner-rotate 1.4s linear infinite;
  }
  .wk-spinner svg {
    display: block;
    inline-size: 100%;
    block-size: 100%;
  }
  .wk-spinner circle {
    stroke: currentColor;
    stroke-linecap: round;
    stroke-dasharray: 1 200;
    stroke-dashoffset: 0;
    animation: wk-spinner-dash 1.4s var(--wk-ease-standard) infinite;
  }
  @keyframes wk-spinner-rotate { to { transform: rotate(360deg); } }
  @keyframes wk-spinner-dash {
    0% { stroke-dasharray: 1 200; stroke-dashoffset: 0; }
    50% { stroke-dasharray: 90 200; stroke-dashoffset: -15; }
    100% { stroke-dasharray: 90 200; stroke-dashoffset: -124; }
  }
  /* Progress indicators are essential UI: slow down under reduced motion, don't remove. */
  @media (prefers-reduced-motion: reduce) {
    .wk-spinner, .wk-spinner circle { animation-duration: 3s; }
  }
}
</style>
