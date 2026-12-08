<script setup lang="ts">
/**
 * WStackCards — stacking-scroll cards: each card sticks a little below the previous one and
 * the cards underneath recede (scale down) as the next card slides over them, like a deck
 * being dealt. Pure layout with `position: sticky`; JS only writes one `--_depth` number per
 * card per frame (rAF-coalesced, passive listener).
 *
 * Reduced motion: cards still stack (that conveys order), but don't scale.
 */
import { computed, onBeforeUnmount, onMounted, ref, useSlots, type VNode, Comment, Fragment } from 'vue'
import type { ScrollTarget } from '../../composables/useScrollBehavior.ts'

defineOptions({ name: 'WStackCards' })

const props = withDefaults(
  defineProps<{
    /** px from the top of the scroller where the first card sticks. */
    top?: number
    /** px each following card sticks below the previous one. */
    offset?: number
    /** scale removed per card stacked on top. */
    scaleStep?: number
    /** Scroll container (element or selector); default the window. */
    scrollTarget?: ScrollTarget
  }>(),
  { top: 72, offset: 16, scaleStep: 0.05, scrollTarget: undefined },
)
defineSlots<{ default?: () => unknown }>()
const slots = useSlots()

function flatten(nodes: VNode[]): VNode[] {
  return nodes.flatMap((n) => (n.type === Fragment ? flatten(n.children as VNode[]) : n.type === Comment ? [] : [n]))
}
const cards = () => flatten((slots.default?.() as VNode[] | undefined) ?? [])
const root = ref<HTMLElement | null>(null)
const count = computed(() => cards().length)

let frame = 0
let scroller: HTMLElement | Window | null = null
function update() {
  frame = 0
  const items = [...(root.value?.children ?? [])] as HTMLElement[]
  const rects = items.map((el) => el.getBoundingClientRect())
  const base = scroller instanceof HTMLElement ? scroller.getBoundingClientRect().top : 0
  const covered = rects.map((r, j) => {
    const stick = base + props.top + j * props.offset
    const range = rects[j - 1]?.height || r.height || 1
    return Math.min(1, Math.max(0, 1 - (r.top - stick) / range))
  })
  items.forEach((el, i) => {
    let depth = 0
    for (let j = i + 1; j < items.length; j++) depth += covered[j]!
    el.style.setProperty('--_depth', depth.toFixed(3))
  })
}
const onScroll = () => {
  if (!frame) frame = requestAnimationFrame(update)
}
onMounted(() => {
  const t = props.scrollTarget
  scroller = typeof t === 'string' ? document.querySelector<HTMLElement>(t) : (t ?? window)
  scroller?.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll, { passive: true })
  update()
})
onBeforeUnmount(() => {
  scroller?.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
  if (frame) cancelAnimationFrame(frame)
})
defineExpose({ update, count })
</script>

<template>
  <div ref="root" class="wk-stack-cards" :style="{ '--_top': `${top}px`, '--_offset': `${offset}px`, '--_step': String(scaleStep) }">
    <div v-for="(card, i) in cards()" :key="card.key ?? i" class="wk-stack-cards__item" :style="{ '--i': i }">
      <component :is="card" />
    </div>
  </div>
</template>

<style>
@layer wavekit.components {
  .wk-stack-cards { display: flex; flex-direction: column; gap: 24px; padding-block-end: 24px; }
  .wk-stack-cards__item {
    --_depth: 0;
    position: sticky;
    inset-block-start: calc(var(--_top) + var(--i) * var(--_offset));
    transform-origin: 50% 0;
    transform: scale(calc(1 - var(--_depth) * var(--_step)));
    will-change: transform;
  }
  @media (prefers-reduced-motion: reduce) { .wk-stack-cards__item { transform: none; } }
  [data-wk-reduced-motion='true'] .wk-stack-cards__item { transform: none; }
}
</style>
