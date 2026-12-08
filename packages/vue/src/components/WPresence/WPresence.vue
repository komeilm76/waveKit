<script setup lang="ts">
/**
 * WPresence — lets children animate **out** before they are removed (`exit` on WMotion /
 * v-motion), and staggers children that enter together.
 *
 * ```vue
 * <WPresence group tag="ul" :stagger="{ each: 40 }">
 *   <WMotion v-for="i in items" :key="i.id" as="li" :initial="{ opacity: 0, y: 12 }"
 *            :animate="{ opacity: 1, y: 0 }" :exit="{ opacity: 0, x: -24 }" />
 * </WPresence>
 * ```
 * Stagger accepts the core options (`from: 'center'`, `grid: [cols, rows]`…) — grids ripple
 * outward from the origin cell. Exits stagger at half the spacing (leaving is quicker).
 */
import { staggerDelays, type StaggerOptions } from '@wavekit/core'
import { onMounted, provide } from 'vue'
import { exitRegistry, PRESENCE_KEY } from '../../motion/presence.ts'

defineOptions({ name: 'WPresence' })

const props = withDefaults(
  defineProps<{
    group?: boolean
    tag?: string
    /** ms between items, or full stagger options. */
    stagger?: number | StaggerOptions
    /** Animate children present on first render (default true). */
    appear?: boolean
    mode?: 'default' | 'out-in' | 'in-out'
  }>(),
  { tag: 'div', stagger: 0, appear: true, mode: 'default' },
)
const emit = defineEmits<{ 'after-leave': [] }>()
defineSlots<{ default?: () => unknown }>()

const opts = (): StaggerOptions => (typeof props.stagger === 'number' ? { each: props.stagger } : props.stagger)

let mounted = false
let enterQueue: Array<(delay: number) => void> = []
let leaveQueue: Array<() => void> = []
let enterScheduled = false
let leaveScheduled = false

provide(PRESENCE_KEY, {
  shouldAnimate: () => mounted || props.appear,
  enter(start) {
    enterQueue.push(start)
    if (enterScheduled) return
    enterScheduled = true
    queueMicrotask(() => {
      const q = enterQueue
      enterQueue = []
      enterScheduled = false
      const delays = staggerDelays(q.length, opts())
      q.forEach((s, i) => s(delays[i] ?? 0))
    })
  },
})
onMounted(() => (mounted = true))

function onLeave(el: Element, done: () => void) {
  const exit = exitRegistry.get(el)
  if (!exit) return done()
  leaveQueue.push(() => void exit().then(() => done()))
  if (leaveScheduled) return
  leaveScheduled = true
  queueMicrotask(() => {
    const q = leaveQueue
    leaveQueue = []
    leaveScheduled = false
    const o = opts()
    const delays = staggerDelays(q.length, { ...o, each: (o.each ?? 0) / 2 })
    q.forEach((run, i) => (delays[i] ? setTimeout(run, delays[i]) : run()))
  })
}
</script>

<template>
  <TransitionGroup v-if="group" :tag="tag" :css="false" @leave="onLeave"><slot /></TransitionGroup>
  <Transition v-else :css="false" :mode="mode === 'default' ? undefined : mode" @leave="onLeave" @after-leave="emit('after-leave')">
    <slot />
  </Transition>
</template>
