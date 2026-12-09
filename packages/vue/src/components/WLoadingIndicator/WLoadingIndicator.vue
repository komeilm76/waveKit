<script setup lang="ts">
/**
 * WLoadingIndicator — the M3 Expressive loading indicator: a shape that morphs through seven
 * Material shapes (soft burst, 9-sided cookie, pentagon, pill, sunny, 4-sided cookie, oval) on a
 * spring while it turns. Use it for waits **under about five seconds** and for pull-to-refresh;
 * for longer or measurable work use WProgress.
 *
 * - `contained`: the shape sits in a primary-container circle (on busy backgrounds, over content,
 *   or in pull-to-refresh).
 * - `value` (0–`max`) makes it determinate: it morphs from a circle to a soft burst and turns half
 *   a revolution as the value grows (pull-to-refresh distance, a short upload).
 * - Accessibility: `role="progressbar"` with `label` (default "Loading"); determinate values are
 *   exposed as `aria-valuenow`. Pass `label=""` when it only decorates something that is already
 *   labelled (e.g. inside a busy button), and it is hidden from assistive technology.
 * - Motion: renders a static first frame on the server, animates with `requestAnimationFrame` only
 *   after mount and only while it is on screen and the tab is visible. Under reduced motion it holds
 *   still and pulses its opacity instead, so it still reads as "working".
 */
import { determinateLoadingFrame, loadingFrame, radiiToPath, type LoadingFrame } from '@wavekit/core'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'

defineOptions({ name: 'WLoadingIndicator' })

const props = withDefaults(
  defineProps<{
    /** Container size in px (M3: 48). The shape fills 38 / 48 of it. */
    size?: number
    contained?: boolean
    color?: 'primary' | 'secondary' | 'tertiary'
    /** Determinate progress (0–`max`). Omit for indeterminate. */
    value?: number
    max?: number
    label?: string
  }>(),
  { size: 48, contained: false, color: 'primary', value: undefined, max: 100, label: 'Loading' },
)

const VIEW = 48
const SHAPE_R = 19 // 38 / 2 in the 48-unit view box
const reduced = useReducedMotion()
const shape = ref<SVGPathElement | null>(null)
const root = ref<HTMLElement | null>(null)

const determinate = computed(() => props.value !== undefined && props.value !== null)
const ratio = computed(() => (determinate.value ? Math.min(1, Math.max(0, props.value! / (props.max || 100))) : 0))
const draw = (f: LoadingFrame) => radiiToPath(f.radii, VIEW / 2, VIEW / 2, SHAPE_R, f.rotation)
/** Server / first-paint frame (also what reduced motion holds). */
const staticPath = computed(() => draw(determinate.value ? determinateLoadingFrame(ratio.value) : loadingFrame(0)))

let raf = 0
let start: number | null = null
let visible = true
let observer: IntersectionObserver | null = null

function frame(now: number) {
  raf = 0
  start ??= now
  shape.value?.setAttribute('d', draw(loadingFrame(now - start)))
  schedule()
}
function schedule() {
  if (raf || determinate.value || reduced.value || !visible || typeof document === 'undefined' || document.hidden) return
  raf = requestAnimationFrame(frame)
}
function stop() {
  if (raf) cancelAnimationFrame(raf)
  raf = 0
}
const onVisibility = () => (document.hidden ? stop() : schedule())

onMounted(() => {
  document.addEventListener('visibilitychange', onVisibility)
  if (typeof IntersectionObserver !== 'undefined' && root.value) {
    observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true
      if (visible) schedule()
      else stop()
    })
    observer.observe(root.value)
  }
  schedule()
})
onBeforeUnmount(() => {
  stop()
  observer?.disconnect()
  if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
})
// Switching mode or motion preference: stop, show the static frame, restart if indeterminate.
watch([determinate, reduced], () => {
  stop()
  shape.value?.setAttribute('d', staticPath.value)
  schedule()
})
</script>

<template>
  <span
    ref="root"
    :class="['wk-loading-indicator', `wk-loading-indicator--${color}`, { 'wk-loading-indicator--contained': contained, 'wk-loading-indicator--still': reduced && !determinate }]"
    :style="{ '--_size': `${size}px` }"
    :role="label ? 'progressbar' : undefined"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : 'true'"
    :aria-valuemin="label && determinate ? 0 : undefined"
    :aria-valuemax="label && determinate ? max : undefined"
    :aria-valuenow="label && determinate ? value : undefined"
  >
    <svg :viewBox="`0 0 ${VIEW} ${VIEW}`" focusable="false" aria-hidden="true">
      <path ref="shape" class="wk-loading-indicator__shape" :d="staticPath" />
    </svg>
  </span>
</template>
