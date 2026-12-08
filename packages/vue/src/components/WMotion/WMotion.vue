<script setup lang="ts">
/**
 * WMotion — declarative, spring-driven motion for any element.
 *
 * ```vue
 * <WMotion :initial="{ opacity: 0, y: 24 }" :in-view="{ opacity: 1, y: 0 }"
 *          :hover="{ scale: 1.03 }" :press="{ scale: 0.97 }" :exit="{ opacity: 0, scale: 0.9 }" />
 * ```
 *
 * - States stack (base < inView < hover < focus < press); every change springs from the
 *   current pose with its velocity (interruptible — see core `MotionController`).
 * - Hover ignores touch; press works with mouse, touch, pen *and* Enter/Space.
 * - `exit` plays when removed inside a `<WPresence>`.
 * - `layout`: FLIPs its own size/position changes (pair with `layoutDependency`).
 * - `layoutId`: shared-element transition with any other WMotion of the same id.
 * - Reduced motion: movement is skipped, opacity still cross-fades.
 */
import {
  createMotionBinding,
  flip,
  getSpring,
  measureBox,
  registerSharedLayout,
  type Box,
  type InViewOptions,
  type MotionBinding,
  type MotionOptions,
  type MotionTransition,
  type Pose,
} from '@wavekit/core'
import { computed, inject, onBeforeUnmount, onBeforeUpdate, onMounted, onUpdated, ref, watch } from 'vue'
import { useMotionEnv } from '../../motion/env.ts'
import { PRESENCE_KEY, exitRegistry } from '../../motion/presence.ts'

defineOptions({ name: 'WMotion' })

const props = withDefaults(
  defineProps<{
    as?: string
    initial?: Pose | false
    animate?: Pose
    hover?: Pose
    press?: Pose
    focus?: Pose
    inView?: Pose
    exit?: Pose
    transition?: MotionTransition
    gestureTransition?: MotionTransition
    exitTransition?: MotionTransition
    inViewOptions?: InViewOptions
    /** Animate this element's own layout changes with FLIP. */
    layout?: boolean
    /** Any value; when it changes, the layout animation is measured around the update. */
    layoutDependency?: unknown
    /** Shared-element id. */
    layoutId?: string
  }>(),
  {
    as: 'div',
    initial: undefined,
    animate: undefined,
    hover: undefined,
    press: undefined,
    focus: undefined,
    inView: undefined,
    exit: undefined,
    transition: undefined,
    gestureTransition: undefined,
    exitTransition: undefined,
    inViewOptions: undefined,
    layoutDependency: undefined,
    layoutId: undefined,
  },
)
defineSlots<{ default?: () => unknown }>()

const el = ref<HTMLElement | null>(null)
const env = useMotionEnv()
const presence = inject(PRESENCE_KEY, null)
let binding: MotionBinding | null = null
let unregisterLayout: (() => void) | null = null

const options = computed<MotionOptions>(() => ({
  initial: props.initial,
  animate: props.animate,
  hover: props.hover,
  press: props.press,
  focus: props.focus,
  inView: props.inView,
  exit: props.exit,
  transition: props.transition,
  gestureTransition: props.gestureTransition,
  exitTransition: props.exitTransition,
  inViewOptions: props.inViewOptions,
}))
const layoutSpring = () => {
  const s = props.transition?.spring
  return typeof s === 'object' ? s : getSpring(s ?? 'default-spatial', env.scheme?.() ?? 'expressive')
}

onMounted(() => {
  const node = el.value!
  const skip = presence ? !presence.shouldAnimate() : false
  binding = createMotionBinding(node, skip ? { ...options.value, initial: false } : options.value, { ...env, autoStart: !presence })
  if (presence) presence.enter((delay) => binding?.start(delay))
  exitRegistry.set(node, () => binding?.exit() ?? Promise.resolve(true))
  if (props.layoutId) unregisterLayout = registerSharedLayout(props.layoutId, node, { spring: layoutSpring, reducedMotion: env.reducedMotion })
})

let lastJson = JSON.stringify(options.value)
watch(options, (o) => {
  const json = JSON.stringify(o)
  if (json === lastJson) return
  lastJson = json
  binding?.update(o)
})

/* ── layout (FLIP of own changes) ── */
let before: Box | null = null
const snapshot = () => {
  if (props.layout && el.value && !env.reducedMotion?.()) before = measureBox(el.value)
}
const play = () => {
  if (!before || !el.value) return
  flip(el.value, before, { spring: layoutSpring() })
  before = null
}
onBeforeUpdate(snapshot)
onUpdated(play)
watch(() => props.layoutDependency, snapshot, { flush: 'pre' })
watch(() => props.layoutDependency, play, { flush: 'post' })

// Vue calls beforeUnmount *before* the presence's leave hook, so tear down listeners and stop
// the enter animation here; `exit()` (registered above) can still animate afterwards.
onBeforeUnmount(() => {
  unregisterLayout?.()
  unregisterLayout = null
  binding?.destroy()
})
</script>

<template>
  <component :is="as" ref="el" :data-wk-layout="layout ? '' : undefined"><slot /></component>
</template>
