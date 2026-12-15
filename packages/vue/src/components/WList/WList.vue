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
import { densityAttrs, type Density } from '../../utils/density.ts'

defineOptions({ name: 'WList' })

const props = withDefaults(
  defineProps<{
    /** Dividers between items. */
    dividers?: boolean
    /** The list's density, cascaded to every item that doesn't set its own: `default` (roomiest), `comfortable`, `compact` (densest). */
    density?: Density
    /** Items have leading avatars / icons — insets dividers to line up with the text. */
    leading?: boolean
    /** Animate insertions / removals (keyed children required). */
    animated?: boolean
    /**
     * `segmented` (M3 Expressive): every item is its own container, separated by small gaps, with
     * large outer corners on the group; the active item rounds fully. Dividers are not drawn.
     */
    variant?: 'standard' | 'segmented'
  }>(),
  { animated: true, variant: 'standard', density: undefined },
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
/**
 * The item's full block-axis footprint. Children can be any keyed element (not only WListItem), so
 * padding, margins and `min-block-size` collapse too — otherwise the item would stop shrinking at
 * its padding/min-height and then snap away.
 */
function expanded(el: HTMLElement): Keyframe {
  const cs = getComputedStyle(el)
  return {
    blockSize: `${el.offsetHeight}px`,
    minBlockSize: '0px',
    paddingBlockStart: cs.paddingBlockStart,
    paddingBlockEnd: cs.paddingBlockEnd,
    marginBlockStart: cs.marginBlockStart,
    marginBlockEnd: cs.marginBlockEnd,
    opacity: 1,
    overflow: 'hidden',
  }
}
const collapsed: Keyframe = {
  blockSize: '0px',
  minBlockSize: '0px',
  paddingBlockStart: '0px',
  paddingBlockEnd: '0px',
  marginBlockStart: '0px',
  marginBlockEnd: '0px',
  opacity: 0,
  overflow: 'hidden',
}
function onEnter(el: Element, done: () => void) {
  animate(el, [collapsed, expanded(el as HTMLElement)], done)
}
function onLeave(el: Element, done: () => void) {
  animate(el, [expanded(el as HTMLElement), collapsed], done)
}
</script>

<template>
  <TransitionGroup
    v-if="animated"
    tag="ul"
    :css="false"
    v-bind="densityAttrs(density)"
    :class="['wk-list', `wk-list--${variant}`, { 'wk-list--dividers': dividers, 'wk-list--leading': leading }]"
    @enter="onEnter"
    @leave="onLeave"
  >
    <slot />
  </TransitionGroup>
  <ul v-else v-bind="densityAttrs(density)" :class="['wk-list', `wk-list--${variant}`, { 'wk-list--dividers': dividers, 'wk-list--leading': leading }]"><slot /></ul>
</template>
