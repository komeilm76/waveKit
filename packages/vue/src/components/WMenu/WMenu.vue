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
 *
 * `glass` (Liquid Glass), as on iOS 26: the button's glass *becomes* the menu. The panel opens over
 * the button's position (its top-start corner on the button's, for `bottom-start`; it flips up near
 * the bottom of the screen), morphing from the button's own rect and corner radius into the full
 * menu, while the button is hidden; on dismissal it folds back into the button, which reappears.
 * `glassMotion` picks how it comes out: `grow` (default) grows the glass out of the button;
 * `drop` is the iOS opening as Glisse measured it: the button's glass draws in, falls away as a drop
 * leaning back towards it, and fills out into the card, carrying the button's icon until it is lost
 * in the glass, with the rows coming into focus inside; closing runs it back.
 * Submenus cascade beside their item as usual. A highlight slides between the rows, and the menu
 * gets the continuous swipe:
 * press the button, slide onto an item without lifting, let go to choose it (a press that starts on
 * an item slides the same way). Release only selects
 * once the pointer has moved past the drag slop, so a still press or a tap just opens the menu.
 */
import { createTypeahead, dragSlop, findEnabledIndex, getDirection, isTypeaheadKey, navigationIntent, type Placement } from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, ref, shallowReactive, watch } from 'vue'
import { vRipple } from '../../directives/ripple.ts'
import WGlass from '../WGlass/WGlass.vue'
import { useGlass } from '../../composables/useGlass.ts'
import { GlassSurface } from '../../utils/GlassSurface.ts'
import { densityAttrs, type Density } from '../../utils/density.ts'
import type { GlassPreference } from '../../context.ts'
import WPopover, { type PopoverCloseReason } from '../WPopover/WPopover.vue'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'
import { createGlassMorph } from './morph.ts'
import type { GlassMenuMotion, MenuItem } from './types.ts'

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
    /** The menu's density, cascaded to every row: `default` (roomiest), `comfortable`, `compact` (densest). Unset inherits the nearest `[data-density]`. */
    density?: Density
    /** External anchor (submenus / context menus). Normally the activator slot is used. */
    anchor?: HTMLElement | null
    /** @internal rendered as a submenu of another WMenu. */
    submenu?: boolean
    /**
     * Liquid Glass surface (`true` = the theme's surface tint, `'dark'` = dark glass, white text) with
     * press-and-slide selection. Unset follows the site-wide `glass` setting (a menu is a layer of its
     * own, so also when opened from inside another glass surface); `false` opts out.
     */
    glass?: GlassPreference
    /** How a glass menu comes out of its button: `grow` (the glass grows out of it) or `drop` (it falls away from it as a drop and fills out, as on iOS). Submenus always cascade. */
    glassMotion?: GlassMenuMotion
    /** Where the menu is teleported (a selector), or `false` to render it in place. Submenus go to the same target (to `body` when rendered in place: inside the parent surface they would be clipped). */
    teleport?: string | false
  }>(),
  { placement: 'bottom-start', label: undefined, anchor: undefined, glass: undefined, glassMotion: 'grow', teleport: 'body' },
)
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{
  select: [value: string | number, item: MenuItem]
  close: [reason: PopoverCloseReason]
  /** The open motion finished (focus is in the menu). */
  opened: []
  /** The close motion finished and the menu left the DOM. */
  closed: []
  /** @internal pointer entered the surface (cancels the parent's pending submenu close). */
  'surface-enter': []
  /** @internal Tab pressed in a submenu: the root moves focus back to its activator. */
  'tab-out': []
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
/** Renders its children only: the plain menu keeps its DOM (`<component :is="Fragment">` can't take slots). */
const glassTint = useGlass(() => props.glass, { layer: true })
// The menu is a layer of its own: its panel content follows the menu's material (WGlass marks it on
// glass, GlassSurface off it), never the activator's surface — and the activator keeps its own.
/** Thicker glass than small controls: a larger panel bends more light (deeper bezel, stronger lensing). */
const glassProps = computed<Record<string, unknown>>(() =>
  glassTint.value
    ? { class: 'wk-menu__glass', radius: 24, bezel: 22, thickness: 40, refraction: 1, blur: 8, specular: 0.6, tint: glassTint.value }
    : {},
)
/** Root glass menus morph out of (and over) their button; submenus cascade beside their item. */
const morphs = computed(() => Boolean(glassTint.value) && !props.submenu)
const reduced = useReducedMotion()
const morph = createGlassMorph({
  anchor: () => popover.value?.anchor as HTMLElement | null | undefined,
  // Only the menu's own button turns into it; an external anchor (a context-menu target) stays.
  hideSource: () => !props.anchor,
  reduced: () => reduced.value,
  radius: 24,
  motion: () => props.glassMotion,
})
onBeforeUnmount(morph.dispose)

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
  emit('opened')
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
/**
 * Tab leaves the menu for the control after (Shift+Tab: before) its button, as if the menu sat right
 * after it. The menu is teleported to the end of the page, so the browser's own Tab would skip
 * everything below the button. Focus moves to the button *within* the keydown and the default action
 * is kept, so the browser continues from there in either direction. Submenus pass it up to the root.
 */
function tabOut() {
  if (props.submenu) {
    emit('tab-out')
  } else {
    const a = popover.value?.anchor as HTMLElement | null | undefined
    a?.focus({ preventScroll: true })
  }
  popover.value?.close('focus-out')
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
    popover.value?.close('esc') // restores focus to the parent item
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    activate(active.value)
  } else if (e.key === 'Tab') {
    tabOut()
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
  endPress()
  active.value = -1
  openSub.value = null
  clearTimeout(hoverTimer)
  typeahead.reset()
  emit('close', reason)
}

/* ── glass: sliding highlight ── */
const highlight = ref<{ y: number; h: number } | null>(null)
function placeHighlight() {
  const el = itemEls[active.value]
  highlight.value = glassTint.value && el && open.value ? { y: el.offsetTop, h: el.offsetHeight } : null
}
watch(active, placeHighlight, { flush: 'post' })

/* ── glass: press the button, slide, release on an item ── */
let press: { id: number; x: number; y: number; slop: number; armed: boolean } | null = null
/** A press-and-slide is choosing: the highlight alone marks the item (no keyboard focus ring). */
const sliding = ref(false)
/** The click that ends a press which opened the menu must not toggle it shut again. */
let swallowClickUntil = -Infinity
/**
 * …nor activate the item that now covers the button. After a touch, the browser's compatibility
 * click is hit-tested where the finger lifted: on the glass menu (it opens over its button), so a
 * plain tap on the button chose the first item. A real tap on an item starts with its own
 * pointerdown, which disarms this; the stray click has none.
 */
let swallowItemClickUntil = -Infinity
function disarmItemClick() {
  swallowItemClickUntil = -Infinity
}
function onItemClick(i: number) {
  if (performance.now() <= swallowItemClickUntil) {
    swallowItemClickUntil = -Infinity
    return
  }
  activate(i, true)
}

function itemIndexAt(x: number, y: number): number {
  const el = document.elementFromPoint(x, y)?.closest('.wk-menu__item')
  return el ? itemEls.indexOf(el as HTMLElement) : -1
}
/**
 * The end of a press-and-slide: choose the row under the pointer. A row that opens a submenu opens
 * it (or keeps it open: sliding onto it may already have, and choosing it again would toggle it shut
 * under the pointer). A row of an open submenu belongs to that menu, so it gets a click of its own.
 */
function chooseAt(x: number, y: number, from: HTMLElement | null) {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('.wk-menu__item')
  if (!el || el === from || el.getAttribute('aria-disabled') === 'true') return
  const i = itemEls.indexOf(el)
  if (i >= 0 && hasChildren(i)) {
    clearTimeout(hoverTimer)
    if (openSub.value !== i) openSubmenu(i, false)
  } else if (i >= 0) activate(i, true)
  else if (el.getAttribute('aria-haspopup') !== 'menu') el.click()
}
function onActivatorPointerDown(e: PointerEvent) {
  swallowClickUntil = -Infinity
  if (!glassTint.value || open.value || props.disabled || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return
  press = { id: e.pointerId, x: e.clientX, y: e.clientY, slop: dragSlop(e.pointerType), armed: false }
  swallowClickUntil = Infinity
  openWith(defaultFocus())
  window.addEventListener('pointermove', onPressMove, true)
  window.addEventListener('pointerup', onPressEnd, true)
  window.addEventListener('pointercancel', onPressEnd, true)
}
function onPressMove(e: PointerEvent) {
  if (!press || e.pointerId !== press.id) return
  if (!press.armed && Math.hypot(e.clientX - press.x, e.clientY - press.y) > press.slop) press.armed = sliding.value = true
  if (!press.armed) return
  const i = itemIndexAt(e.clientX, e.clientY)
  if (i >= 0 && !disabledAt(i) && active.value !== i) focusItem(i)
}
function endPress() {
  press = null
  sliding.value = false
  window.removeEventListener('pointermove', onPressMove, true)
  window.removeEventListener('pointerup', onPressEnd, true)
  window.removeEventListener('pointercancel', onPressEnd, true)
}
/** The press's own mouse/tap focus lands on the button after the menu opened: move it into the menu. */
function focusIntoMenu() {
  if (!open.value || listEl.value?.contains(document.activeElement)) return
  focusItem(active.value >= 0 && !disabledAt(active.value) ? active.value : findEnabledIndex(disabledAt, props.items.length, -1, 1))
}
function onPressEnd(e: PointerEvent) {
  if (!press || e.pointerId !== press.id) return
  const armed = press.armed
  endPress()
  focusIntoMenu()
  // A click follows a release over the button (always for touch: the button holds the pointer).
  swallowClickUntil = performance.now() + 1000
  swallowItemClickUntil = performance.now() + 1000
  if (e.type !== 'pointerup' || !armed) return
  chooseAt(e.clientX, e.clientY, null)
}
function onActivatorClick() {
  if (performance.now() <= swallowClickUntil) {
    swallowClickUntil = -Infinity
    focusIntoMenu()
    return
  }
  if (props.disabled) return
  if (open.value) popover.value?.close('toggle')
  else open.value = true
}
onBeforeUnmount(endPress)

/* ── glass: press an item, slide to another, release on it ── */
let itemPress: { id: number; x: number; y: number; slop: number; from: number; armed: boolean } | null = null
function onListPointerDown(e: PointerEvent) {
  disarmItemClick()
  if (!glassTint.value || press || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return
  const from = itemIndexAt(e.clientX, e.clientY)
  if (from < 0) return
  itemPress = { id: e.pointerId, x: e.clientX, y: e.clientY, slop: dragSlop(e.pointerType), from, armed: false }
  window.addEventListener('pointermove', onItemPressMove, true)
  window.addEventListener('pointerup', onItemPressEnd, true)
  window.addEventListener('pointercancel', onItemPressEnd, true)
}
function onItemPressMove(e: PointerEvent) {
  if (!itemPress || e.pointerId !== itemPress.id) return
  // Past the slop the press is choosing: the highlight follows the pointer, and the row it started
  // on loses its pressed layer (the browser keeps :active there until the release).
  if (!itemPress.armed && Math.hypot(e.clientX - itemPress.x, e.clientY - itemPress.y) > itemPress.slop) itemPress.armed = sliding.value = true
  if (!itemPress.armed) return
  const i = itemIndexAt(e.clientX, e.clientY)
  if (i >= 0 && !disabledAt(i) && active.value !== i) focusItem(i)
}
function endItemPress() {
  itemPress = null
  sliding.value = false
  window.removeEventListener('pointermove', onItemPressMove, true)
  window.removeEventListener('pointerup', onItemPressEnd, true)
  window.removeEventListener('pointercancel', onItemPressEnd, true)
}
function onItemPressEnd(e: PointerEvent) {
  if (!itemPress || e.pointerId !== itemPress.id) return
  const { armed, from } = itemPress
  endItemPress()
  if (e.type !== 'pointerup' || !armed) return
  // A release on the row the press began on is an ordinary click (it activates that row). On another
  // row the browser sends the click to their common ancestor, so choose the row here.
  chooseAt(e.clientX, e.clientY, itemEls[from] ?? null)
}
onBeforeUnmount(endItemPress)
const activatorProps = computed(() =>
  glassTint.value
    ? { onKeydown: onActivatorKeydown, onPointerdown: onActivatorPointerDown, onClick: onActivatorClick, style: { touchAction: 'pinch-zoom' } }
    : { onKeydown: onActivatorKeydown },
)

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
    :cover="morphs"
    :motion="morphs ? morph : undefined"
    :auto-focus="false"
    :disabled="disabled"
    :anchor="anchor"
    :activator-props="activatorProps"
    :surface-class="['wk-menu', { 'wk-menu--submenu': submenu, 'wk-menu--glass': glassTint, 'wk-menu--sliding': sliding }]"
    :glass="false"
    :teleport="teleport"
    @opened="onOpened"
    @closed="emit('closed')"
    @close="onClose"
  >
    <template v-if="$slots.activator" #activator="slotProps"><slot name="activator" v-bind="slotProps" /></template>
    <component :is="glassTint ? WGlass : GlassSurface" v-bind="glassTint ? glassProps : { on: false }">
    <div ref="listEl" v-bind="densityAttrs(density)" class="wk-menu__list" role="none" @keydown="onMenuKeydown" @pointerenter="emit('surface-enter')" @pointerdown="onListPointerDown">
      <span
        v-if="highlight"
        class="wk-menu__highlight"
        aria-hidden="true"
        :style="{ transform: `translateY(${highlight.y}px)`, blockSize: `${highlight.h}px` }"
      />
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
          @click="onItemClick(i)"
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
          :glass="glassTint ?? false"
          :teleport="teleport === false ? 'body' : teleport"
          :open="openSub === i"
          @update:open="(v: boolean) => setSub(i, v)"
          @select="onSubSelect"
          @close="onSubClose"
          @tab-out="tabOut"
          @surface-enter="cancelHover"
        />
      </template>
    </div>
    </component>
    <!-- The glass's rim and drop shadow, on their own element so the morph can shape them (a clip would cut them off). -->
    <span v-if="glassTint" class="wk-menu__rim" aria-hidden="true" />
  </WPopover>
</template>
