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
  DRAG_START_THRESHOLD,
  createFocusTrap,
  createVelocityTracker,
  getDirection,
  lockScroll,
  rubberBand,
  shouldDismiss,
  type FocusTrap,
} from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useThemeScope } from '../../composables/useThemeScope.ts'
import WNavItem from '../WNavItem/WNavItem.vue'
import type { NavItem } from '../WNavItem/types.ts'

defineOptions({ name: 'WNavigationDrawer' })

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
const emit = defineEmits<{ select: [item: NavItem]; reselect: [item: NavItem]; close: [reason: 'esc' | 'scrim' | 'swipe' | 'select'] }>()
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

function close(reason: 'esc' | 'scrim' | 'swipe' | 'select') {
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
  if (e.key === 'Escape' && !e.defaultPrevented) {
    e.preventDefault()
    close('esc')
  }
}

watch(
  open,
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
let drag: { x: number; y: number; id: number; axis: 'x' | 'y' | null } | null = null
const velocity = createVelocityTracker()
function onPointerDown(e: PointerEvent) {
  if (!props.modal || e.button > 0) return
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId, axis: null }
  velocity.reset()
  velocity.add(e.clientX, e.timeStamp)
}
function onPointerMove(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  const dx = e.clientX - drag.x
  const dy = e.clientY - drag.y
  velocity.add(e.clientX, e.timeStamp)
  if (!drag.axis) {
    if (Math.hypot(dx, dy) < DRAG_START_THRESHOLD) return
    // Vertical intent = scrolling the list; let it be.
    drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
    if (drag.axis === 'x') (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  }
  if (drag.axis !== 'x') return
  dragging.value = true
  const toward = dx * closingSign.value // positive = toward the closing edge
  dragX.value = toward >= 0 ? dx : rubberBand(toward) * closingSign.value
}
function onPointerUp() {
  if (!drag) return
  const wasX = drag.axis === 'x'
  drag = null
  if (!wasX) return
  dragging.value = false
  const distance = dragX.value * closingSign.value
  const width = panel.value?.offsetWidth || 320
  if (distance > 0 && shouldDismiss(distance, width, velocity.velocity() * closingSign.value)) close('swipe')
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
  <Teleport v-else :to="teleport || 'body'" :disabled="teleport === false">
    <Transition name="wk-nav-drawer">
      <div
        v-if="open"
        v-bind="scope.attrs"
        :dir="dir"
        :class="['wk-nav-drawer', 'wk-nav-drawer--modal', { 'wk-nav-drawer--dragging': dragging }]"
        :style="[scope.style, { '--_drag': `${dragX}px` }]"
      >
        <div class="wk-nav-drawer__scrim" aria-hidden="true" @click="close('scrim')" />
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
          @pointercancel="onPointerUp"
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

<style>
@layer wavekit.components {
  .wk-nav-drawer { font-family: var(--wk-font-sans); color: var(--wk-color-on-surface-variant); }
  .wk-nav-drawer--standard { inline-size: 360px; max-inline-size: 100%; block-size: 100%; background-color: var(--wk-color-surface); overflow-y: auto; }
  .wk-nav-drawer--modal { position: fixed; inset: 0; z-index: var(--wk-z-modal); }
  .wk-nav-drawer__scrim {
    position: absolute;
    inset: 0;
    background-color: var(--wk-color-scrim);
    opacity: 0.32;
    transition: opacity var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects);
    -webkit-tap-highlight-color: transparent;
  }
  .wk-nav-drawer__panel {
    position: absolute;
    inset-block: 0;
    inset-inline-start: 0;
    box-sizing: border-box;
    inline-size: min(360px, calc(100vw - 56px));
    background-color: var(--wk-color-surface-container-low);
    border-start-end-radius: var(--wk-radius-lg);
    border-end-end-radius: var(--wk-radius-lg);
    box-shadow: var(--wk-elevation-1);
    overflow-y: auto;
    overscroll-behavior: contain;
    touch-action: pan-y;
    transform: translate3d(var(--_drag, 0px), 0, 0);
    transition: transform var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial);
    outline: none;
  }
  .wk-nav-drawer--dragging .wk-nav-drawer__panel { transition: none; }
  .wk-nav-drawer__content {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: max(12px, env(safe-area-inset-top, 0px)) 12px max(12px, env(safe-area-inset-bottom, 0px));
  }
  .wk-nav-drawer__title {
    margin: 0;
    padding: 18px 16px;
    font-size: var(--wk-type-title-sm-size);
    font-weight: 500;
    color: var(--wk-color-on-surface-variant);
  }
  .wk-nav-drawer__footer { margin-block-start: auto; padding-block-start: 16px; }

  /* enter / leave */
  .wk-nav-drawer-enter-from .wk-nav-drawer__panel,
  .wk-nav-drawer-leave-to .wk-nav-drawer__panel { transform: translate3d(-100%, 0, 0); }
  [dir='rtl'].wk-nav-drawer-enter-from .wk-nav-drawer__panel,
  [dir='rtl'].wk-nav-drawer-leave-to .wk-nav-drawer__panel { transform: translate3d(100%, 0, 0); }
  .wk-nav-drawer-enter-from .wk-nav-drawer__scrim,
  .wk-nav-drawer-leave-to .wk-nav-drawer__scrim { opacity: 0; }
  .wk-nav-drawer-enter-active, .wk-nav-drawer-leave-active { transition: opacity var(--wk-spring-default-spatial-duration) linear; }
  .wk-nav-drawer-leave-active .wk-nav-drawer__panel {
    transition: transform var(--wk-duration-short4) var(--wk-ease-emphasized-accelerate);
  }
  @media (prefers-reduced-motion: reduce) {
    .wk-nav-drawer-enter-from .wk-nav-drawer__panel, .wk-nav-drawer-leave-to .wk-nav-drawer__panel { transform: none; opacity: 0; }
    .wk-nav-drawer__panel { transition: opacity var(--wk-duration-short4) linear; }
  }
}
</style>
