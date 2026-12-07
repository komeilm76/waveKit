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
 */
import { onDismiss } from '@wavekit/core'
import { onBeforeUnmount, ref, useId, watch } from 'vue'
import WFab from '../WFab/WFab.vue'
import type { FabMenuItem } from './types.ts'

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
const emit = defineEmits<{ select: [value: string | number, item: FabMenuItem] }>()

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
  if (item.disabled) return
  emit('select', item.value, item)
  close(true)
}

watch(open, (isOpen) => {
  stop?.()
  stop = null
  if (isOpen && root.value) {
    stop = onDismiss({
      inside: () => [root.value],
      onDismiss: (reason) => close(reason === 'escape'),
    })
  }
})
onBeforeUnmount(() => stop?.())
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

<style>
@layer wavekit.components {
  .wk-fab-menu { position: relative; display: inline-flex; flex-direction: column-reverse; align-items: flex-end; gap: 8px; }
  .wk-fab-menu--fixed {
    position: fixed;
    z-index: var(--wk-z-sticky);
    inset-inline-end: max(16px, env(safe-area-inset-right, 0px));
    inset-block-end: calc(16px + env(safe-area-inset-bottom, 0px) + var(--wk-fab-offset, 0px));
  }
  .wk-fab-menu__icon {
    position: absolute;
    display: inline-flex;
    inline-size: var(--_icon);
    block-size: var(--_icon);
    transition:
      transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial),
      opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  .wk-fab-menu__icon svg { inline-size: 100%; block-size: 100%; fill: currentColor; }
  .wk-fab-menu__icon--close { opacity: 0; transform: rotate(-90deg) scale(0.6); }
  .wk-fab-menu--open .wk-fab-menu__icon--open { opacity: 0; transform: rotate(90deg) scale(0.6); }
  .wk-fab-menu--open .wk-fab-menu__icon--close { opacity: 1; transform: none; }
  .wk-fab-menu--open .wk-fab-menu__fab { --_bg: var(--wk-color-primary); --_fg: var(--wk-color-on-primary); border-radius: var(--wk-radius-full); }

  .wk-fab-menu__list {
    display: flex;
    flex-direction: column-reverse;
    align-items: flex-end;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  /* Keep the list rendered while closing so items can fold back; [hidden] only removes it from AT / tab order. */
  .wk-fab-menu__list[hidden] { display: flex; visibility: hidden; transition: visibility 0s linear 300ms; }
  .wk-fab-menu__item {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    block-size: 56px;
    padding-inline: 16px 24px;
    border: 0;
    border-radius: var(--wk-radius-full);
    background-color: var(--wk-color-primary-container);
    color: var(--wk-color-on-primary-container);
    font-family: var(--wk-font-sans);
    font-size: var(--wk-type-title-md-size);
    font-weight: 500;
    cursor: pointer;
    box-shadow: var(--wk-elevation-1);
    transform-origin: right bottom;
    transform: translate3d(0, 24px, 0) scale(0.6);
    opacity: 0;
    transition:
      transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial) calc((var(--n) - 1 - var(--i)) * 20ms),
      opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects) calc((var(--n) - 1 - var(--i)) * 20ms);
  }
  .wk-fab-menu__item:dir(rtl) { transform-origin: left bottom; }
  .wk-fab-menu--open .wk-fab-menu__item {
    transform: none;
    opacity: 1;
    transition-delay: calc(var(--i) * 30ms);
  }
  .wk-fab-menu__item:focus-visible { outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color); outline-offset: 2px; }
  @media (hover: hover) { .wk-fab-menu__item:hover { box-shadow: var(--wk-elevation-2); filter: brightness(0.97); } }
  .wk-fab-menu__item[aria-disabled='true'] { opacity: 0.38; cursor: not-allowed; }
  @media (prefers-reduced-motion: reduce) {
    .wk-fab-menu__item { transform: none; transition-property: opacity; }
  }
}
</style>
