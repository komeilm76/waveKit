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
import { flip, getSpring, measureBox, staggerDelays, type Box, type StaggerOptions } from '@wavekit/core'
import { onBeforeUnmount, onBeforeUpdate, onMounted, onUpdated, provide, ref } from 'vue'
import { useMotionEnv } from '../../motion/env.ts'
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
/** Staggered exits still waiting for their delay — run at once if the presence unmounts. */
const pendingExits = new Map<ReturnType<typeof setTimeout>, () => void>()
onBeforeUnmount(() => {
  for (const [timer, run] of pendingExits) {
    clearTimeout(timer)
    run()
  }
  pendingExits.clear()
})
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

/* ── moves: children with `layout` FLIP when the group reorders or a sibling leaves ── */
const env = useMotionEnv()
const groupRef = ref<{ $el?: Element } | null>(null)
const leaving = new WeakSet<Element>()
type Snapshot = Map<HTMLElement, Box>
function snapshotLayout(): Snapshot {
  const map: Snapshot = new Map()
  if (!props.group || env.reducedMotion?.()) return map
  const container = groupRef.value?.$el
  if (!(container instanceof HTMLElement)) return map
  for (const child of container.children) {
    if (child instanceof HTMLElement && child.hasAttribute('data-wk-layout') && !leaving.has(child)) map.set(child, measureBox(child))
  }
  return map
}
function playLayout(snap: Snapshot) {
  if (!snap.size) return
  const spring = getSpring('default-spatial', env.scheme?.() ?? 'expressive')
  snap.forEach((box, el) => el.isConnected && !leaving.has(el) && flip(el, box, { spring }))
}
let before: Snapshot = new Map()
onBeforeUpdate(() => (before = snapshotLayout()))
onUpdated(() => {
  playLayout(before)
  before = new Map()
})

function onLeave(el: Element, done: () => void) {
  leaving.add(el)
  const finish = () => {
    const snap = snapshotLayout() // siblings close the gap smoothly
    done()
    playLayout(snap)
  }
  const exit = exitRegistry.get(el)
  if (!exit) return finish()
  leaveQueue.push(() => void exit().then(finish))
  if (leaveScheduled) return
  leaveScheduled = true
  queueMicrotask(() => {
    const q = leaveQueue
    leaveQueue = []
    leaveScheduled = false
    const o = opts()
    const delays = staggerDelays(q.length, { ...o, each: (o.each ?? 0) / 2 })
    q.forEach((run, i) => {
      if (!delays[i]) return run()
      const timer = setTimeout(() => {
        pendingExits.delete(timer)
        run()
      }, delays[i])
      pendingExits.set(timer, run)
    })
  })
}
</script>

<template>
  <TransitionGroup v-if="group" ref="groupRef" :tag="tag" :css="false" @leave="onLeave"><slot /></TransitionGroup>
  <Transition v-else :css="false" :mode="mode === 'default' ? undefined : mode" @leave="onLeave" @after-leave="emit('after-leave')">
    <slot />
  </Transition>
</template>
