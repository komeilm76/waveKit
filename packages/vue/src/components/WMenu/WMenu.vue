<script setup lang="ts">
/**
 * WMenu — WAI-ARIA menu button pattern on top of WPopover.
 *
 * Keyboard (from the activator): Enter / Space / ↓ open and focus the first item, ↑ opens
 * and focuses the last. Inside: ↑ ↓ Home End move (skipping disabled), type-to-select,
 * Enter / Space activate, Esc closes and returns focus, Tab closes and continues tabbing.
 * Pointer: items are 48 px tall on touch screens, 40 px with a precise pointer; hovering an
 * item focuses it so mouse and keyboard never show two different "current" items.
 */
import { createTypeahead, findEnabledIndex, isTypeaheadKey, navigationIntent, type Placement } from '@wavekit/core'
import { nextTick, ref } from 'vue'
import { vRipple } from '../../directives/ripple.ts'
import WPopover from '../WPopover/WPopover.vue'
import type { MenuItem } from './types.ts'

defineOptions({ name: 'WMenu' })

const props = withDefaults(
  defineProps<{
    items: MenuItem[]
    placement?: Placement
    /** Accessible name of the menu (defaults to the activator's name via aria-labelledby). */
    label?: string
    /** Keep the menu open after selecting (useful for checkable items). */
    keepOpen?: boolean
    disabled?: boolean
  }>(),
  { placement: 'bottom-start', label: undefined },
)
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ select: [value: string | number, item: MenuItem] }>()
defineSlots<{
  activator?: (p: { props: Record<string, unknown>; open: boolean }) => unknown
  item?: (p: { item: MenuItem }) => unknown
}>()

const popover = ref<InstanceType<typeof WPopover> | null>(null)
const itemEls: HTMLElement[] = []
const active = ref(-1)
const typeahead = createTypeahead()
const disabledAt = (i: number) => Boolean(props.items[i]?.disabled)
let pendingFocus: 'first' | 'last' = 'first'

function focusItem(i: number) {
  if (i < 0) return
  active.value = i
  itemEls[i]?.focus({ preventScroll: false })
}

function onOpened() {
  const n = props.items.length
  focusItem(pendingFocus === 'last' ? findEnabledIndex(disabledAt, n, n, -1) : findEnabledIndex(disabledAt, n, -1, 1))
  pendingFocus = 'first'
}

function openWith(where: 'first' | 'last') {
  if (props.disabled) return
  pendingFocus = where
  if (open.value) onOpened()
  else open.value = true
}

function onActivatorKeydown(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    openWith('first')
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    openWith('last')
  }
}

function activate(i: number) {
  const item = props.items[i]
  if (!item || item.disabled) return
  emit('select', item.value, item)
  if (!props.keepOpen) popover.value?.close('select')
}

function onMenuKeydown(e: KeyboardEvent) {
  const n = props.items.length
  const intent = navigationIntent(e.key, 'vertical')
  if (intent) {
    e.preventDefault()
    const from = active.value
    focusItem(
      intent === 'first'
        ? findEnabledIndex(disabledAt, n, -1, 1)
        : intent === 'last'
          ? findEnabledIndex(disabledAt, n, n, -1)
          : findEnabledIndex(disabledAt, n, from, intent === 'next' ? 1 : -1),
    )
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    activate(active.value)
  } else if (e.key === 'Tab') {
    popover.value?.close('focus-out')
  } else if (isTypeaheadKey(e)) {
    const i = typeahead.search(e.key, props.items.map((it) => it.label), active.value, disabledAt)
    if (i >= 0) focusItem(i)
  }
}

function onPointerMove(i: number, e: PointerEvent) {
  if (e.pointerType === 'mouse' && active.value !== i && !disabledAt(i)) focusItem(i)
}

function onClose() {
  active.value = -1
  typeahead.reset()
}

defineExpose({ close: () => popover.value?.close('programmatic'), focusItem: (i: number) => nextTick(() => focusItem(i)) })
</script>

<template>
  <WPopover
    ref="popover"
    v-model:open="open"
    role="menu"
    :label="label"
    :placement="placement"
    :auto-focus="false"
    :disabled="disabled"
    :activator-props="{ onKeydown: onActivatorKeydown }"
    surface-class="wk-menu"
    @opened="onOpened"
    @close="onClose"
  >
    <template #activator="slotProps"><slot name="activator" v-bind="slotProps" /></template>
    <div class="wk-menu__list" role="none" @keydown="onMenuKeydown">
      <template v-for="(item, i) in items" :key="item.value">
        <div v-if="item.divider && i > 0" class="wk-menu__divider" role="separator" />
        <div
          :ref="(el) => (itemEls[i] = el as HTMLElement)"
          v-ripple="!item.disabled"
          :class="['wk-menu__item', { 'wk-menu__item--danger': item.danger }]"
          :role="item.checked !== undefined ? 'menuitemcheckbox' : 'menuitem'"
          :aria-checked="item.checked"
          :aria-disabled="item.disabled ? 'true' : undefined"
          tabindex="-1"
          @click="activate(i)"
          @pointermove="onPointerMove(i, $event)"
        >
          <slot name="item" :item="item">
            <span v-if="item.checked !== undefined" class="wk-menu__check" aria-hidden="true">
              <svg v-if="item.checked" viewBox="0 0 24 24"><path d="M9.55 18 3.85 12.3l1.43-1.43 4.27 4.28 9.17-9.18 1.43 1.43Z" fill="currentColor" /></svg>
            </span>
            <span v-else-if="item.icon" class="wk-menu__icon" aria-hidden="true" v-html="item.icon" />
            <span class="wk-menu__label">{{ item.label }}</span>
            <kbd v-if="item.shortcut" class="wk-menu__shortcut">{{ item.shortcut }}</kbd>
          </slot>
        </div>
      </template>
    </div>
  </WPopover>
</template>

<style>
@layer wavekit.components {
  .wk-menu { padding-block: 8px; min-inline-size: 180px; }
  .wk-menu__item {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    min-block-size: 48px;
    padding-inline: 16px 20px;
    font-size: var(--wk-type-body-lg-size);
    line-height: var(--wk-type-body-lg-line-height);
    cursor: pointer;
    outline: none;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
  }
  @media (pointer: fine) { .wk-menu__item { min-block-size: 40px; font-size: var(--wk-type-body-md-size); } }
  .wk-menu__item::before {
    content: '';
    position: absolute;
    inset: 0;
    background-color: currentColor;
    opacity: 0;
    transition: opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  .wk-menu__item:focus::before { opacity: var(--wk-state-hover); }
  .wk-menu__item:focus-visible { outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color); outline-offset: calc(var(--wk-focus-ring-width) * -1); }
  .wk-menu__item:active::before { opacity: var(--wk-state-pressed); }
  .wk-menu__item[aria-disabled='true'] { opacity: 0.38; cursor: not-allowed; }
  .wk-menu__item--danger { color: var(--wk-color-error); }
  .wk-menu__icon, .wk-menu__check { display: inline-flex; inline-size: 24px; block-size: 24px; flex: none; align-items: center; justify-content: center; font-size: 20px; color: var(--wk-color-on-surface-variant); }
  .wk-menu__check svg { inline-size: 20px; block-size: 20px; color: var(--wk-color-primary); }
  .wk-menu__label { flex: 1; white-space: nowrap; }
  .wk-menu__shortcut { font: inherit; font-size: var(--wk-type-label-md-size); color: var(--wk-color-on-surface-variant); }
  .wk-menu__divider { block-size: 1px; margin-block: 8px; background-color: var(--wk-color-outline-variant); }
}
</style>
