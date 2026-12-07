<script setup lang="ts">
/**
 * WList — vertical list container (`ul`). Items added / removed animate: removed items
 * collapse their height (so the rest *slide* up instead of jumping) and new items expand in.
 * Reduced motion: instant.
 */
import { provide } from 'vue'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'
import { useWaveKit } from '../../context.ts'
import { getSpring, settleTime } from '@wavekit/core'
import { LIST_KEY } from './context.ts'

defineOptions({ name: 'WList' })

const props = withDefaults(
  defineProps<{
    /** Dividers between items. */
    dividers?: boolean
    /** Items have leading avatars / icons — insets dividers to line up with the text. */
    leading?: boolean
    /** Animate insertions / removals (keyed children required). */
    animated?: boolean
  }>(),
  { animated: true },
)
defineSlots<{ default?: () => unknown }>()
provide(LIST_KEY, { dividers: () => props.dividers })

const config = useWaveKit()
const reduced = useReducedMotion()
// Height changes are layout-affecting, so use the non-bouncy standard scheme's settle time.
const duration = () => (reduced.value ? 0 : Math.min(400, Math.round(settleTime(getSpring('default-spatial', config.motion)) * 1000)))

function animate(el: Element, frames: Keyframe[], done: () => void) {
  const node = el as HTMLElement
  const d = duration()
  if (!d || typeof node.animate !== 'function') return done()
  const a = node.animate(frames, { duration: d, easing: 'cubic-bezier(0.2, 0, 0, 1)' })
  a.onfinish = done
  a.oncancel = done
}
function onEnter(el: Element, done: () => void) {
  const h = (el as HTMLElement).offsetHeight
  animate(el, [{ blockSize: '0px', opacity: 0, overflow: 'hidden' }, { blockSize: `${h}px`, opacity: 1, overflow: 'hidden' }], done)
}
function onLeave(el: Element, done: () => void) {
  const h = (el as HTMLElement).offsetHeight
  animate(el, [{ blockSize: `${h}px`, opacity: 1, overflow: 'hidden' }, { blockSize: '0px', opacity: 0, overflow: 'hidden' }], done)
}
</script>

<template>
  <TransitionGroup
    v-if="animated"
    tag="ul"
    :css="false"
    :class="['wk-list', { 'wk-list--dividers': dividers, 'wk-list--leading': leading }]"
    @enter="onEnter"
    @leave="onLeave"
  >
    <slot />
  </TransitionGroup>
  <ul v-else :class="['wk-list', { 'wk-list--dividers': dividers, 'wk-list--leading': leading }]"><slot /></ul>
</template>

<style>
@layer wavekit.components {
  .wk-list {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 8px 0;
    list-style: none;
    background-color: var(--wk-color-surface);
    font-family: var(--wk-font-sans);
  }
  .wk-list--dividers > .wk-list-item + .wk-list-item::before {
    content: '';
    position: absolute;
    z-index: 2;
    inset-block-start: 0;
    inset-inline: 0;
    block-size: 1px;
    background-color: var(--wk-color-outline-variant);
    pointer-events: none;
  }
  .wk-list--dividers.wk-list--leading > .wk-list-item + .wk-list-item::before { inset-inline-start: 72px; }
}
</style>
