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
/** One child for `<Transition>`; keyed children for `group`. */
defineSlots<{ default?: () => unknown }>()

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
    // Take leaving items out of flow so siblings can FLIP into place smoothly. The item is pinned to
    // exactly its current border box: offset* measure the border box, while `left/top` place the
    // margin box and `width/height` follow `box-sizing` — so zero the margins and force border-box,
    // otherwise items with margins jump and padded content-box items grow as they start leaving.
    const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = node
    Object.assign(node.style, {
      position: 'absolute',
      left: `${offsetLeft}px`,
      top: `${offsetTop}px`,
      width: `${offsetWidth}px`,
      height: `${offsetHeight}px`,
      margin: '0',
      boxSizing: 'border-box',
    })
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
