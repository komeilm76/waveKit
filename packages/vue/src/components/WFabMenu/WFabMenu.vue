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
 */
import { onDismiss } from '@wavekit/core'
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import WFab from '../WFab/WFab.vue'
import type { FabMenuItem } from './types.ts'
import { motionSettled } from '../../utils/motion.ts'

defineOptions({ name: 'WFabMenu' })

withDefaults(
  defineProps<{
    items: FabMenuItem[]
    /** Accessible name of the FAB. */
    label?: string
    icon?: string
    color?: 'primary-container' | 'secondary-container' | 'tertiary-container'
    fixed?: boolean
  }>(),
  { label: 'Actions', icon: undefined, color: 'primary-container' },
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
// supersedes the pending `closed`).
let motion = 0
watch(open, (isOpen) => {
  const token = ++motion
  void nextTick(async () => {
    await motionSettled(root.value?.querySelector('.wk-fab-menu__list'))
    if (token !== motion) return
    if (isOpen) emit('opened')
    else emit('closed')
  })
})
onBeforeUnmount(() => {
  stop?.()
  motion++
})
</script>

<template>
  <div ref="root" :class="['wk-fab-menu', { 'wk-fab-menu--open': open, 'wk-fab-menu--fixed': fixed }]">
    <WFab
      :color="color"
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
    <ul :id="listId" class="wk-fab-menu__list" :hidden="!open || undefined" :aria-label="label">
      <li v-for="(item, i) in items" :key="item.value" :style="{ '--i': i, '--n': items.length }">
        <button type="button" class="wk-fab-menu__item" :aria-disabled="item.disabled ? 'true' : undefined" :tabindex="open ? 0 : -1" @click="choose(item)">
          <span v-if="item.icon" class="wk-fab__svg" aria-hidden="true" v-html="item.icon" />
          <span>{{ item.label }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>
