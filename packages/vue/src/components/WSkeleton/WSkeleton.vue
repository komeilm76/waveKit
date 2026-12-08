<script setup lang="ts">
/**
 * WSkeleton — a placeholder shaped like the content that is loading, so the layout doesn't
 * jump when it arrives (no cumulative layout shift) and the wait *feels* shorter than a
 * spinner. Decorative: hidden from assistive tech. Put `aria-busy="true"` on the region that
 * is loading and announce completion there instead.
 *
 * The shimmer is a single moving gradient (compositor-only `background-position`); reduced
 * motion switches to a static tint.
 */
import { computed } from 'vue'

defineOptions({ name: 'WSkeleton' })

const props = withDefaults(
  defineProps<{
    shape?: 'text' | 'rect' | 'circle' | 'rounded'
    /** Number of text lines (shape="text"); the last one is shorter, like real paragraphs. */
    lines?: number
    width?: string | number
    height?: string | number
    animation?: 'wave' | 'pulse' | 'none'
  }>(),
  { shape: 'text', lines: 1, width: undefined, height: undefined, animation: 'wave' },
)
const size = (v: string | number | undefined) => (typeof v === 'number' ? `${v}px` : v)
const style = computed(() => ({ inlineSize: size(props.width), blockSize: size(props.height) }))
</script>

<template>
  <span v-if="shape === 'text' && lines > 1" class="wk-skeleton-lines" aria-hidden="true" :style="{ inlineSize: size(width) }">
    <span
      v-for="i in lines"
      :key="i"
      :class="['wk-skeleton', 'wk-skeleton--text', `wk-skeleton--${animation}`]"
      :style="{ inlineSize: i === lines ? '60%' : undefined, blockSize: size(height) }"
    />
  </span>
  <span v-else :class="['wk-skeleton', `wk-skeleton--${shape}`, `wk-skeleton--${animation}`]" :style="style" aria-hidden="true" />
</template>
