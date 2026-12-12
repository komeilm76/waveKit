<script setup lang="ts">
/**
 * WFabMenu — M3 Expressive FAB menu: the FAB opens a short stack of related actions.
 *
 *  - The FAB morphs: icon cross-rotates into ✕, colour shifts to primary, corners round.
 *  - Actions spring out of the FAB with a 30 ms stagger (closest first) and fold back in
 *    reverse order; reduced motion → a simple fade.
 *  - Toggle button with `aria-expanded` / `aria-controls`; the actions follow it in tab
 *    order. Esc closes and refocuses the FAB; outside press closes; choosing an action
 *    closes and emits `select`.
 *  - `opened` / `closed` fire when the actions have finished springing out / folding back.
 *  - **Liquid Glass** (`glass`, or the site-wide `glass` setting): the FAB is prominent glass (tinted
 *    with its colour, primary while open) and every action is a capsule of clear glass that buds off
 *    the FAB as a drop and flows out into place (see `drops.ts`): its glass is laid out at full size
 *    and never stretched, the corners are always half the drop's height, and the drop is frosted
 *    glass of its own shape until it lands into the refracting capsule. Closing sinks them back,
 *    farthest first.
 */
import { onDismiss, type GlassPreference } from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import WFab from '../WFab/WFab.vue'
import WGlass from '../WGlass/WGlass.vue'
import type { FabMenuItem } from './types.ts'
import { createFabDrops } from './drops.ts'
import { motionSettled } from '../../utils/motion.ts'
import { useGlass } from '../../composables/useGlass.ts'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'

defineOptions({ name: 'WFabMenu' })

const props = withDefaults(
  defineProps<{
    items: FabMenuItem[]
    /** Accessible name of the FAB. */
    label?: string
    icon?: string
    color?: 'primary-container' | 'secondary-container' | 'tertiary-container'
    fixed?: boolean
    /** Liquid Glass: `true` (adaptive), `'light'`, `'dark'` or `false`; unset follows the site-wide setting. */
    glass?: GlassPreference
  }>(),
  { label: 'Actions', icon: undefined, color: 'primary-container', glass: undefined },
)
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{
  select: [value: string | number, item: FabMenuItem]
  /** The actions have finished springing out (at once under reduced motion). */
  opened: []
  /** The actions have finished folding back. */
  closed: []
}>()

const root = ref<HTMLElement | null>(null)
const listId = `wk-fab-menu-${useId()}`
let stop: (() => void) | null = null

const glassTint = useGlass(() => props.glass)
const reduced = useReducedMotion()
/** Glass actions still sinking back: the hidden list stays on screen until they are in. */
const settling = ref(false)
const drops = createFabDrops({
  items: () => [...(root.value?.querySelectorAll<HTMLElement>('.wk-fab-menu__item') ?? [])],
  reduced: () => reduced.value,
  rtl: () => (root.value ? getComputedStyle(root.value).direction === 'rtl' : false),
})
/** Thin glass on the actions (their bend kept in the rim, clear of the label). */
const itemBezel = 14
const glassItems = computed(() => glassTint.value !== null)

function fabEl() {
  return root.value?.querySelector<HTMLElement>('.wk-fab') ?? null
}
function close(refocus = false) {
  open.value = false
  if (refocus) fabEl()?.focus()
}
function choose(item: FabMenuItem) {
  // Closed (folding back): a late click on an action must not choose it a second time.
  if (item.disabled || !open.value) return
  emit('select', item.value, item)
  close(true)
}

// Immediate: an initially-open menu must be dismissible too. The first run happens synchronously in
// setup (before `root` is set, whatever the flush), so `inside` is resolved lazily. Immediate watchers
// also run during SSR — onDismiss is a no-op without a document.
watch(
  open,
  (isOpen) => {
    stop?.()
    stop = null
    if (isOpen) {
      stop = onDismiss({
        inside: () => [root.value],
        onDismiss: (reason) => close(reason === 'escape'),
      })
    }
  },
  { immediate: true },
)
// `opened` / `closed` after the stagger: only for the latest change (a reopen while folding back
// supersedes the pending `closed`). Glass actions are moved by script (after the list has rendered,
// before it paints: post flush), the standard ones by their CSS transitions.
let motion = 0
watch(
  open,
  (isOpen) => {
    const token = ++motion
    const settled = () => {
      if (token !== motion) return
      settling.value = false
      if (isOpen) emit('opened')
      else emit('closed')
    }
    if (glassItems.value) {
      drops.run(isOpen ? 'open' : 'close', settled)
      return
    }
    void nextTick(async () => {
      await motionSettled(root.value?.querySelector('.wk-fab-menu__list'))
      settled()
    })
  },
  { flush: 'post' },
)
// Closing glass actions keep the list on screen: set before the render that hides it (pre flush).
watch(open, (isOpen) => {
  settling.value = glassItems.value && !isOpen
})
// Glass switched off (or on) mid-motion: the script lets go and the CSS takes over.
watch(glassItems, () => {
  drops.stop()
  settling.value = false
})
onBeforeUnmount(() => {
  stop?.()
  drops.stop()
  motion++
})
</script>

<template>
  <div ref="root" :class="['wk-fab-menu', { 'wk-fab-menu--open': open, 'wk-fab-menu--fixed': fixed, 'wk-fab-menu--glass': glassItems }]">
    <WFab
      :color="color"
      :glass="glassTint ?? false"
      :aria-label="label"
      :aria-expanded="open ? 'true' : 'false'"
      :aria-controls="listId"
      class="wk-fab-menu__fab"
      @click="open = !open"
    >
      <template #icon>
        <span class="wk-fab-menu__icon wk-fab-menu__icon--open">
          <span v-if="icon" class="wk-fab__svg" v-html="icon" />
          <svg v-else viewBox="0 0 24 24"><path d="M11 19v-6H5v-2h6V5h2v6h6v2h-6v6Z" /></svg>
        </span>
        <span class="wk-fab-menu__icon wk-fab-menu__icon--close">
          <svg viewBox="0 0 24 24"><path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" /></svg>
        </span>
      </template>
    </WFab>
    <ul :id="listId" :class="['wk-fab-menu__list', { 'wk-fab-menu__list--settling': settling }]" :hidden="!open || undefined" :aria-label="label">
      <li v-for="(item, i) in items" :key="item.value" :style="{ '--i': i, '--n': items.length }">
        <button
          type="button"
          :class="['wk-fab-menu__item', { 'wk-fab-menu__item--glass': glassItems, 'wk-fab-menu__item--glass-dark': glassTint === 'dark' }]"
          :aria-disabled="item.disabled ? 'true' : undefined"
          :tabindex="open ? 0 : -1"
          @click="choose(item)"
        >
          <template v-if="glassTint">
            <span class="wk-fab-menu__drop" aria-hidden="true" />
            <WGlass
              as="span"
              class="wk-glass-layer wk-glass-layer--thin"
              radius="auto"
              :bezel="itemBezel"
              :thickness="itemBezel * 1.5"
              :blur="2"
              :specular="0.55"
              :tint="glassTint"
            />
            <span class="wk-fab-menu__content">
              <span v-if="item.icon" class="wk-fab__svg" aria-hidden="true" v-html="item.icon" />
              <span>{{ item.label }}</span>
            </span>
          </template>
          <template v-else>
            <span v-if="item.icon" class="wk-fab__svg" aria-hidden="true" v-html="item.icon" />
            <span>{{ item.label }}</span>
          </template>
        </button>
      </li>
    </ul>
  </div>
</template>
