<script setup lang="ts">
/**
 * WScrollProgress — reading-progress bar. Uses a native scroll-driven animation
 * (`animation-timeline: scroll()`, runs on the compositor, zero JS) where supported and a
 * rAF-coalesced JS fallback elsewhere. Decorative, so hidden from assistive tech.
 */
import { supportsScrollTimeline } from '@wavekit/core'
import { computed, onMounted, ref } from 'vue'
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
// Decided after mount and kept reactive: a container passed from a template ref is still null
// during setup (deciding then tracked the page instead of the box), and the server cannot know
// browser support (deciding during hydration mismatched the server's JS-fallback markup).
const mounted = ref(false)
onMounted(() => (mounted.value = true))
const native = computed(() => mounted.value && !props.container && supportsScrollTimeline())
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
