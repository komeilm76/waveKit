<script setup lang="ts">
/**
 * Locks content to an aspect ratio with native CSS `aspect-ratio` (no padding hacks).
 * Media children (img/video/iframe/canvas) fill the box with `object-fit`.
 * Reserving space up front prevents layout shift (CLS) while media loads.
 */
import { computed } from 'vue'

defineOptions({ name: 'WAspectRatio' })

const props = withDefaults(defineProps<{ ratio?: number | string; fit?: 'cover' | 'contain' | 'fill'; as?: string }>(), {
  ratio: '16 / 9',
  fit: 'cover',
  as: 'div',
})

/** Accepts 1.5, "16/9", "16:9" or "4 / 3". */
const cssRatio = computed(() => {
  if (typeof props.ratio === 'number') return String(props.ratio)
  const [w, h] = props.ratio.split(/[/:]/).map((s) => Number(s.trim()))
  return w && h ? `${w} / ${h}` : '16 / 9'
})
</script>

<template>
  <component :is="as" class="wk-aspect" :style="{ aspectRatio: cssRatio, '--wk-aspect-fit': fit }">
    <slot />
  </component>
</template>

<style>
@layer wavekit.components {
  .wk-aspect {
    position: relative;
    inline-size: 100%;
    overflow: hidden;
  }
  .wk-aspect > :is(img, video, iframe, canvas, picture, svg) {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    object-fit: var(--wk-aspect-fit, cover);
    border: 0;
  }
}
</style>
