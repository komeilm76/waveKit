<script setup lang="ts">
/**
 * WMenu — WAI-ARIA menu button pattern on top of WPopover, with cascading submenus.
 *
 * Keyboard (from the activator): Enter / Space / ↓ open and focus the first item, ↑ opens
 * and focuses the last. Inside: ↑ ↓ Home End move (skipping disabled), type-to-select,
 * Enter / Space activate, Esc closes one level and returns focus, Tab closes everything.
 * Submenus: → (← in RTL) or Enter opens and focuses the first child; ← (→ in RTL) closes back
 * to the parent item.
 *
 * Pointer: items are 48 px tall on touch screens, 40 px with a precise pointer. Hovering an
 * item focuses it so mouse and keyboard never show two "current" items. Submenus open on
 * hover after a short intent delay (120 ms) and close with a grace period (300 ms), so a
 * diagonal mouse path toward the submenu doesn't snap it shut; entering the submenu cancels
 * the pending close. On touch, tapping the item toggles its submenu.
 */
import { createTypeahead, findEnabledIndex, getDirection, isTypeaheadKey, navigationIntent, type Placement } from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, ref, shallowReactive } from 'vue'
import { vRipple } from '../../directives/ripple.ts'
import WPopover, { type PopoverCloseReason } from '../WPopover/WPopover.vue'
import type { MenuItem } from './types.ts'

defineOptions({ name: 'WMenu' })

const props = withDefaults(
  defineProps<{
    items: MenuItem[]
    placement?: Placement
    /** Accessible name of the menu. */
    label?: string
    /** Keep the menu open after selecting (useful for checkable items). */
    keepOpen?: boolean
    disabled?: boolean
    /** External anchor (submenus / context menus). Normally the activator slot is used. */
    anchor?: HTMLElement | null
    /** @internal rendered as a submenu of another WMenu. */
    submenu?: boolean
  }>(),
  { placement: 'bottom-start', label: undefined, anchor: undefined },
)
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{
  select: [value: string | number, item: MenuItem]
  close: [reason: PopoverCloseReason]
  /** @internal pointer entered the surface (cancels the parent's pending submenu close). */
  'surface-enter': []
}>()
defineSlots<{
  activator?: (p: { props: Record<string, unknown>; open: boolean }) => unknown
  item?: (p: { item: MenuItem }) => unknown
}>()

interface MenuApi {
  openWith: (where: 'first' | 'last' | 'none') => void
}

const popover = ref<InstanceType<typeof WPopover> | null>(null)
const listEl = ref<HTMLElement | null>(null)
const itemEls = shallowReactive<HTMLElement[]>([])
const subMenus: Array<MenuApi | null> = []
const active = ref(-1)
const openSub = ref<number | null>(null)
const rtl = ref(false)
const typeahead = createTypeahead()
const disabledAt = (i: number) => Boolean(props.items[i]?.disabled)
const hasChildren = (i: number) => Boolean(props.items[i]?.children?.length)
const defaultFocus = () => (props.submenu ? 'none' : 'first') as 'first' | 'last' | 'none'
let pendingFocus = defaultFocus()
let hoverTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(hoverTimer))

const subPlacement = computed<Placement>(() => (rtl.value ? 'left-start' : 'right-start'))

function setItemEl(i: number, el: unknown) {
  // Only write real changes: inline function refs are re-run (null, el) on every render.
  if (el instanceof HTMLElement && itemEls[i] !== el) itemEls[i] = el
}
function setSubMenu(i: number, api: unknown) {
  subMenus[i] = (api as MenuApi | null) ?? null
}

function focusItem(i: number) {
  if (i < 0) return
  active.value = i
  itemEls[i]?.focus({ preventScroll: false })
}

function onOpened() {
  rtl.value = getDirection(listEl.value) === 'rtl'
  const n = props.items.length
  if (pendingFocus === 'first') focusItem(findEnabledIndex(disabledAt, n, -1, 1))
  else if (pendingFocus === 'last') focusItem(findEnabledIndex(disabledAt, n, n, -1))
  pendingFocus = defaultFocus()
}

function openWith(where: 'first' | 'last' | 'none') {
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

/* ── submenus ── */
function setSub(i: number, isOpen: boolean) {
  if (isOpen) openSub.value = i
  else if (openSub.value === i) openSub.value = null
}
function openSubmenu(i: number, focusFirst: boolean) {
  clearTimeout(hoverTimer)
  if (disabledAt(i)) return
  if (focusFirst) subMenus[i]?.openWith('first')
  else openSub.value = i
}
function onSubSelect(value: string | number, item: MenuItem) {
  emit('select', value, item)
  if (!props.keepOpen) popover.value?.close(props.submenu ? 'programmatic' : 'select')
}
function onSubClose(reason: PopoverCloseReason) {
  // Tab out of a submenu closes the whole chain.
  if (reason === 'focus-out') popover.value?.close('focus-out')
}

/* ── activation ── */
function activate(i: number, viaPointer = false) {
  const item = props.items[i]
  if (!item || item.disabled) return
  if (hasChildren(i)) {
    if (viaPointer) {
      if (openSub.value === i) openSub.value = null
      else openSubmenu(i, false)
    } else {
      openSubmenu(i, true)
    }
    return
  }
  // A submenu closes silently: focus is restored by the root menu, not to this level's item.
  if (!props.keepOpen) popover.value?.close(props.submenu ? 'programmatic' : 'select')
  emit('select', item.value, item)
}

function onMenuKeydown(e: KeyboardEvent) {
  const n = props.items.length
  const forward = rtl.value ? 'ArrowLeft' : 'ArrowRight'
  const back = rtl.value ? 'ArrowRight' : 'ArrowLeft'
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
  } else if (e.key === forward && hasChildren(active.value)) {
    e.preventDefault()
    openSubmenu(active.value, true)
  } else if (e.key === back && props.submenu) {
    e.preventDefault()
    popover.value?.close('escape') // restores focus to the parent item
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
  if (e.pointerType !== 'mouse' || disabledAt(i)) return
  if (active.value !== i) focusItem(i)
  if (hasChildren(i)) {
    if (openSub.value !== i) {
      clearTimeout(hoverTimer)
      hoverTimer = setTimeout(() => openSubmenu(i, false), 120)
    } else {
      clearTimeout(hoverTimer)
    }
  } else if (openSub.value !== null) {
    clearTimeout(hoverTimer)
    hoverTimer = setTimeout(() => (openSub.value = null), 300)
  }
}

function cancelHover() {
  clearTimeout(hoverTimer)
}

function onClose(reason: PopoverCloseReason) {
  active.value = -1
  openSub.value = null
  clearTimeout(hoverTimer)
  typeahead.reset()
  emit('close', reason)
}

defineExpose({
  openWith,
  close: () => popover.value?.close('programmatic'),
  focusItem: (i: number) => nextTick(() => focusItem(i)),
})
</script>

<template>
  <WPopover
    ref="popover"
    v-model:open="open"
    role="menu"
    :label="label"
    :placement="placement"
    :offset="submenu ? 2 : 4"
    :auto-focus="false"
    :disabled="disabled"
    :anchor="anchor"
    :activator-props="{ onKeydown: onActivatorKeydown }"
    :surface-class="['wk-menu', { 'wk-menu--submenu': submenu }]"
    @opened="onOpened"
    @close="onClose"
  >
    <template v-if="$slots.activator" #activator="slotProps"><slot name="activator" v-bind="slotProps" /></template>
    <div ref="listEl" class="wk-menu__list" role="none" @keydown="onMenuKeydown" @pointerenter="emit('surface-enter')">
      <template v-for="(item, i) in items" :key="item.value">
        <div v-if="item.divider && i > 0" class="wk-menu__divider" role="separator" />
        <div
          :ref="(el) => setItemEl(i, el)"
          v-ripple="!item.disabled"
          :class="[
            'wk-menu__item',
            { 'wk-menu__item--danger': item.danger, 'wk-menu__item--expanded': openSub === i },
          ]"
          :role="item.checked !== undefined ? 'menuitemcheckbox' : 'menuitem'"
          :aria-checked="item.checked"
          :aria-disabled="item.disabled ? 'true' : undefined"
          :aria-haspopup="item.children?.length ? 'menu' : undefined"
          :aria-expanded="item.children?.length ? (openSub === i ? 'true' : 'false') : undefined"
          tabindex="-1"
          @click="activate(i, true)"
          @pointermove="onPointerMove(i, $event)"
        >
          <slot name="item" :item="item">
            <span v-if="item.checked !== undefined" class="wk-menu__check" aria-hidden="true">
              <svg v-if="item.checked" viewBox="0 0 24 24"><path d="M9.55 18 3.85 12.3l1.43-1.43 4.27 4.28 9.17-9.18 1.43 1.43Z" fill="currentColor" /></svg>
            </span>
            <span v-else-if="item.icon" class="wk-menu__icon" aria-hidden="true" v-html="item.icon" />
            <span class="wk-menu__label">{{ item.label }}</span>
            <kbd v-if="item.shortcut" class="wk-menu__shortcut">{{ item.shortcut }}</kbd>
            <svg v-if="item.children?.length" class="wk-menu__chevron" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12.6 12 8 7.4 9.4 6l6 6-6 6L8 16.6Z" fill="currentColor" />
            </svg>
          </slot>
        </div>
        <WMenu
          v-if="item.children?.length"
          :ref="(api) => setSubMenu(i, api)"
          submenu
          :items="item.children"
          :label="item.label"
          :anchor="itemEls[i] ?? null"
          :placement="subPlacement"
          :keep-open="keepOpen"
          :open="openSub === i"
          @update:open="(v: boolean) => setSub(i, v)"
          @select="onSubSelect"
          @close="onSubClose"
          @surface-enter="cancelHover"
        />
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
  .wk-menu__chevron { inline-size: 20px; block-size: 20px; margin-inline-end: -8px; color: var(--wk-color-on-surface-variant); }
  .wk-menu__chevron:dir(rtl) { scale: -1 1; }
  .wk-menu__item--expanded::before { opacity: var(--wk-state-hover); }
  .wk-menu__divider { block-size: 1px; margin-block: 8px; background-color: var(--wk-color-outline-variant); }
}
</style>
