<script setup lang="ts">
/**
 * WTransition — enter/leave presets for Vue's <Transition>/<TransitionGroup>.
 *
 * - Entrances use a *spatial spring* (physically based, compositor-only CSS `linear()`).
 * - Exits are shorter and accelerate out (users care about what comes next, not what leaves).
 * - `group` + `stagger` cascades list items; moves are animated (FLIP) automatically.
 * - Reduced motion collapses every preset into a cross-fade (meaning preserved, motion removed).
 */
import { computed, Transition, TransitionGroup } from 'vue'
import type { TransitionPreset } from './types.ts'

defineOptions({ name: 'WTransition' })

const props = withDefaults(
  defineProps<{
    name?: TransitionPreset
    group?: boolean
    /** Delay between group items in ms. */
    stagger?: number
    /** Use the spatial spring for entrances (default) or an emphasized-decelerate curve. */
    spring?: boolean
    /** Override enter duration (ms). */
    duration?: number
    appear?: boolean
    mode?: 'in-out' | 'out-in' | 'default'
    tag?: string
  }>(),
  { name: 'fade-up', stagger: 0, spring: true, duration: undefined, mode: undefined, tag: 'div' },
)

const kind = computed(() => (props.group ? TransitionGroup : Transition))
const style = computed(() => ({
  '--wk-t-enter-easing': props.spring ? 'var(--wk-spring-default-spatial)' : 'var(--wk-ease-emphasized-decelerate)',
  '--wk-t-enter-duration': props.duration
    ? `${props.duration}ms`
    : props.spring
      ? 'var(--wk-spring-default-spatial-duration)'
      : 'var(--wk-duration-medium2)',
}))

function onBeforeEnter(el: Element) {
  const node = el as HTMLElement
  Object.entries(style.value).forEach(([k, v]) => node.style.setProperty(k, v))
  if (props.group && props.stagger) {
    const index = Number(node.dataset.index ?? Array.prototype.indexOf.call(node.parentElement?.children ?? [], node))
    node.style.animationDelay = `${Math.max(0, index) * props.stagger}ms`
  }
}
function onAfterEnter(el: Element) {
  ;(el as HTMLElement).style.animationDelay = ''
}
function onBeforeLeave(el: Element) {
  const node = el as HTMLElement
  node.style.animationDelay = ''
  if (props.group) {
    // Take leaving items out of flow so siblings can FLIP into place smoothly.
    const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = node
    Object.assign(node.style, { position: 'absolute', left: `${offsetLeft}px`, top: `${offsetTop}px`, width: `${offsetWidth}px`, height: `${offsetHeight}px` })
  }
}
</script>

<template>
  <component
    :is="kind"
    :name="`wk-t-${name}`"
    :appear="appear"
    v-bind="group ? { tag, style: { position: 'relative' } } : { mode }"
    @before-enter="onBeforeEnter"
    @after-enter="onAfterEnter"
    @before-leave="onBeforeLeave"
  >
    <slot />
  </component>
</template>

<style>
@layer wavekit.components {
  [class*='wk-t-'][class*='-enter-active'] {
    animation-duration: var(--wk-t-enter-duration, var(--wk-spring-default-spatial-duration));
    animation-timing-function: var(--wk-t-enter-easing, var(--wk-spring-default-spatial));
    animation-fill-mode: both;
  }
  [class*='wk-t-'][class*='-leave-active'] {
    animation-duration: var(--wk-duration-short4);
    animation-timing-function: var(--wk-ease-emphasized-accelerate);
    animation-fill-mode: both;
  }
  [class*='wk-t-'][class*='-move'] { transition: transform var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial); }

  .wk-t-fade-enter-active { animation-name: wk-fade-in; }
  .wk-t-fade-leave-active { animation-name: wk-fade-out; }
  .wk-t-fade-up-enter-active { animation-name: wk-fade-in-up; }
  .wk-t-fade-up-leave-active { animation-name: wk-fade-out-down; }
  .wk-t-fade-down-enter-active { animation-name: wk-fade-in-down; }
  .wk-t-fade-down-leave-active { animation-name: wk-fade-out-up; }
  .wk-t-fade-left-enter-active { animation-name: wk-fade-in-left; }
  .wk-t-fade-left-leave-active { animation-name: wk-fade-out-left; }
  .wk-t-fade-right-enter-active { animation-name: wk-fade-in-right; }
  .wk-t-fade-right-leave-active { animation-name: wk-fade-out-right; }
  .wk-t-scale-enter-active { animation-name: wk-scale-in; }
  .wk-t-scale-leave-active { animation-name: wk-scale-out; }
  .wk-t-zoom-enter-active { animation-name: wk-zoom-in; }
  .wk-t-zoom-leave-active { animation-name: wk-zoom-out; }
  .wk-t-blur-enter-active { animation-name: wk-blur-in; }
  .wk-t-blur-leave-active { animation-name: wk-blur-out; }
  .wk-t-flip-x-enter-active { animation-name: wk-flip-in-x; }
  .wk-t-flip-x-leave-active { animation-name: wk-flip-out-x; }
  .wk-t-flip-y-enter-active { animation-name: wk-flip-in-y; }
  .wk-t-flip-y-leave-active { animation-name: wk-flip-out-y; }
  .wk-t-rotate-enter-active { animation-name: wk-rotate-in; }
  .wk-t-rotate-leave-active { animation-name: wk-rotate-out; }
  .wk-t-slide-up-enter-active { animation-name: wk-slide-in-up; }
  .wk-t-slide-up-leave-active { animation-name: wk-slide-out-down; }
  .wk-t-slide-down-enter-active { animation-name: wk-slide-in-down; }
  .wk-t-slide-down-leave-active { animation-name: wk-slide-out-up; }
  .wk-t-slide-left-enter-active { animation-name: wk-slide-in-left; }
  .wk-t-slide-left-leave-active { animation-name: wk-slide-out-left; }
  .wk-t-slide-right-enter-active { animation-name: wk-slide-in-right; }
  .wk-t-slide-right-leave-active { animation-name: wk-slide-out-right; }

  @media (prefers-reduced-motion: reduce) {
    [class*='wk-t-slide-'][class*='-enter-active'] { animation-name: wk-fade-in; }
    [class*='wk-t-slide-'][class*='-leave-active'] { animation-name: wk-fade-out; }
  }
}
</style>
