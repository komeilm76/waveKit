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
