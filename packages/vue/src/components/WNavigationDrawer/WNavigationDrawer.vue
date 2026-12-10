<script setup lang="ts">
/**
 * WNavigationDrawer — navigation in a side sheet.
 *
 *  - `modal` (default): teleported over a scrim; WAI-ARIA modal dialog semantics (focus trap,
 *    focus restore, scroll lock, Esc). Slides in from the inline-start edge (right in RTL)
 *    with a default spatial spring; **swipe toward the edge to close** — follows the finger
 *    1:1, closes on distance (> 30 %) or a flick (> 0.6 px/ms), rubber-bands when pulled
 *    inward. Choosing a destination closes it (`closeOnSelect`).
 *  - `modal=false`: a standard, in-flow drawer (expanded/large windows) that is simply a `nav`.
 *
 * Content: `items` (+ optional `sections` headings via `header`/default slots).
 */
import {
  createDragSession,
  createFocusTrap,
  getDirection,
  lockScroll,
  rubberBand,
  shouldDismiss,
  suppressNextClick,
  type FocusTrap,
} from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useThemeScope } from '../../composables/useThemeScope.ts'
import WNavItem from '../WNavItem/WNavItem.vue'
import type { NavItem } from '../WNavItem/types.ts'
import { useClientTeleport } from '../../composables/useClientTeleport.ts'

/** Same vocabulary as WDialog / WSideSheet: `'backdrop'` is a scrim click, `'drag'` a swipe-to-dismiss. */
export type NavigationDrawerCloseReason = 'esc' | 'backdrop' | 'drag' | 'select'

defineOptions({ name: 'WNavigationDrawer' })

// Teleported content renders client-side only (see useClientTeleport: SSR hydration).
const teleportReady = useClientTeleport()

const props = withDefaults(
  defineProps<{
    items?: NavItem[]
    label?: string
    modal?: boolean
    closeOnSelect?: boolean
    /** Heading shown above the destinations. */
    title?: string
    teleport?: string | false
  }>(),
  { items: () => [], label: 'Main', modal: true, closeOnSelect: true, title: undefined, teleport: 'body' },
)
const open = defineModel<boolean>('open', { default: false })
const model = defineModel<string | number | null>({ default: null })
const emit = defineEmits<{
  select: [item: NavItem]
  reselect: [item: NavItem]
  close: [reason: NavigationDrawerCloseReason]
  /** Modal only: the enter transition finished (like WDialog). */
  opened: []
  /** Modal only: the leave transition finished and the drawer is gone from the DOM. */
  closed: []
}>()
defineSlots<{
  header?: () => unknown
  default?: () => unknown
  footer?: () => unknown
  icon?: (p: { item: NavItem; active: boolean }) => unknown
}>()

const scope = useThemeScope()
const panel = ref<HTMLElement | null>(null)
const dir = ref<'ltr' | 'rtl'>('ltr')
const dragX = ref(0) // signed px toward the closing edge is negative in LTR
const dragging = ref(false)
let trap: FocusTrap | null = null
let unlock: (() => void) | null = null

function close(reason: NavigationDrawerCloseReason) {
  if (!open.value) return
  open.value = false
  emit('close', reason)
}

function onSelect(item: NavItem) {
  if (model.value === item.value) emit('reselect', item)
  else {
    model.value = item.value
    emit('select', item)
  }
  if (props.modal && props.closeOnSelect) close('select')
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing) {
    e.preventDefault()
    close('esc')
  }
}

// Source = "open AND rendered" — see WDialog: a hydrated, initially-open modal drawer renders its
// teleported panel after mount, and the focus trap must wait for it.
watch(
  () => open.value && teleportReady.value,
  async (isOpen) => {
    if (!props.modal || typeof document === 'undefined') return
    if (isOpen) {
      dir.value = getDirection(document.activeElement)
      unlock = lockScroll()
      await nextTick()
      if (panel.value) {
        trap = createFocusTrap(panel.value, {
          initialFocus: () => panel.value?.querySelector<HTMLElement>('[aria-current="page"]') ?? null,
        })
        trap.activate()
      }
    } else {
      trap?.deactivate()
      trap = null
      unlock?.()
      unlock = null
      dragX.value = 0
    }
  },
  { immediate: true, flush: 'post' },
)
onBeforeUnmount(() => {
  trap?.deactivate()
  unlock?.()
})

/* ── swipe to close ── */
const closingSign = computed(() => (dir.value === 'rtl' ? 1 : -1)) // direction that closes
// Vertical intent = scrolling the list; let it be (the session rejects it).
const drag = createDragSession({ axis: 'x' })
function onPointerDown(e: PointerEvent) {
  if (!props.modal || e.button > 0) return
  drag.start(e)
}
function onPointerMove(e: PointerEvent) {
  const m = drag.move(e)
  if (m?.phase !== 'dragging') return
  if (m.started) (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  const dx = m.delta
  dragging.value = true
  const toward = dx * closingSign.value // positive = toward the closing edge
  dragX.value = toward >= 0 ? dx : rubberBand(toward) * closingSign.value
}
/** pointercancel / lostpointercapture: the gesture was taken away (scroll takeover, capture lost) —
 * snap back and never commit. lostpointercapture also follows every pointerup, when this is a no-op. */
function onPointerCancel(e: PointerEvent) {
  if (!drag.cancel(e)) return
  dragging.value = false
  dragX.value = 0
}
function onPointerUp(e: PointerEvent) {
  const release = drag.end(e)
  if (!release) return
  dragging.value = false
  // Releasing a drag over a nav link must not follow it.
  suppressNextClick(panel.value)
  const distance = dragX.value * closingSign.value
  const width = panel.value?.offsetWidth || 320
  if (distance > 0 && shouldDismiss(distance, width, release.velocity * closingSign.value)) close('drag')
  else dragX.value = 0
}
</script>

<template>
  <nav v-if="!modal" :aria-label="label" class="wk-nav-drawer wk-nav-drawer--standard">
    <div class="wk-nav-drawer__content">
      <slot name="header"><h2 v-if="title" class="wk-nav-drawer__title">{{ title }}</h2></slot>
      <WNavItem v-for="item in items" :key="item.value" :item="item" layout="drawer" :active="model === item.value" @select="onSelect">
        <template v-if="$slots.icon" #icon="p"><slot name="icon" v-bind="p" /></template>
      </WNavItem>
      <slot />
      <div v-if="$slots.footer" class="wk-nav-drawer__footer"><slot name="footer" /></div>
    </div>
  </nav>
  <Teleport v-else-if="teleportReady" :to="teleport || 'body'" :disabled="teleport === false">
    <Transition name="wk-nav-drawer" @after-enter="emit('opened')" @after-leave="emit('closed')">
      <div
        v-if="open"
        v-bind="scope.attrs"
        :dir="dir"
        :class="['wk-nav-drawer', 'wk-nav-drawer--modal', { 'wk-nav-drawer--dragging': dragging }]"
        :style="[scope.style, { '--_drag': `${dragX}px` }]"
      >
        <div class="wk-nav-drawer__scrim" aria-hidden="true" @click="close('backdrop')" />
        <div
          ref="panel"
          class="wk-nav-drawer__panel"
          role="dialog"
          aria-modal="true"
          :aria-label="title || label"
          @keydown="onKeydown"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerCancel"
          @lostpointercapture.self="onPointerCancel"
        >
          <nav :aria-label="label" class="wk-nav-drawer__content">
            <slot name="header"><h2 v-if="title" class="wk-nav-drawer__title">{{ title }}</h2></slot>
            <WNavItem v-for="item in items" :key="item.value" :item="item" layout="drawer" :active="model === item.value" @select="onSelect">
              <template v-if="$slots.icon" #icon="p"><slot name="icon" v-bind="p" /></template>
            </WNavItem>
            <slot />
            <div v-if="$slots.footer" class="wk-nav-drawer__footer"><slot name="footer" /></div>
          </nav>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
