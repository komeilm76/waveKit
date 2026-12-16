<script setup lang="ts">
/**
 * WNavigationDrawer — navigation in a side sheet, DUAL-MODE on the shared `glass` contract
 * (prop → provider):
 *
 *  - **Material** (the default): the M3 drawer — a surface panel (`modal=false`: an in-flow
 *    standard drawer that is simply a `nav`; `modal`: a sheet over a scrim with the dialog
 *    semantics below), items with the pill/state layer/ripple, labelled sections with dividers.
 *  - **Liquid Glass** (`glass` truthy): a wide vertical panel of regular glass (the glass tabs'
 *    system, §37 of liquid-glass.md). Two liquid glasses, exactly as WGlassTabs: the fixed panel
 *    (bezel 16, thickness 24, `tint`) holding the title, the destinations and the footer; the
 *    floating lens — at rest a soft pill marks the selection and the glass is invisible;
 *    selecting lifts the lens into clear glass, springs it across and drops it; the destination
 *    under the lens magnifies and tints. `curvature` shapes the lifted lens; `bubble` sizes it;
 *    inline rows (icon beside the label); the lens is draggable (`draggable`, default on).
 *    Glass-only knobs do nothing on the Material drawer.
 *
 *  - `modal` (default): teleported over a scrim; WAI-ARIA modal dialog semantics (focus trap,
 *    focus restore, scroll lock, Esc). Slides in from the inline-start edge (right in RTL)
 *    with a default spatial spring; **swipe toward the edge to close** — follows the finger
 *    1:1, closes on distance (> 30 %) or a flick (> 0.6 px/ms), rubber-bands when pulled
 *    inward. Choosing a destination closes it (`closeOnSelect`).
 *  - Content: `items`, then labelled `sections` (a divider and a headline before each group; one
 *    `v-model` across all of them), then the default slot. Items with `to` render router links.
 *  - Hover/press dim the destination's content on glass (0.72/0.56, the selected one excluded);
 *    focus is the destination's own ring; one roving tab stop, ↑/↓, Home/End.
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
  type GlassPreference,
} from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useThemeScope } from '../../composables/useThemeScope.ts'
import { useClientTeleport } from '../../composables/useClientTeleport.ts'
import { useGlass } from '../../composables/useGlass.ts'
import { isTopModal, pushModal, removeModal } from '../../utils/modal-stack.ts'
import WNavCore from '../WNavigation/WNavCore.vue'
import type { GlassBubble, GlassCurvature, NavItem, NavSection } from '../WNavigation/types.ts'

/** Same vocabulary as WDialog / WSideSheet: `'backdrop'` is a scrim click, `'drag'` a swipe-to-dismiss. */
export type NavigationDrawerCloseReason = 'esc' | 'backdrop' | 'drag' | 'select'

defineOptions({ name: 'WNavigationDrawer' })

// Teleported content renders client-side only (see useClientTeleport: SSR hydration).
const teleportReady = useClientTeleport()

const props = withDefaults(
  defineProps<{
    items?: NavItem[]
    /** Further groups of destinations, each after a divider and its optional headline. */
    sections?: NavSection[]
    label?: string
    modal?: boolean
    closeOnSelect?: boolean
    /** Heading shown above the destinations. */
    title?: string
    teleport?: string | false
    /** Liquid Glass or the Material default — an explicit value wins, otherwise the nearest provider's. */
    glass?: GlassPreference
    /** The panel glass's tint: `'light'`, `'dark'`, or `'none'` (clear). Default: the `glass` decision's. Glass-only. */
    tint?: 'light' | 'dark' | 'none'
    /** The lifted lens's shape (the glass tabs' `curvature`). Glass-only. */
    curvature?: GlassCurvature
    /** The lifted lens's size (the glass tabs' `bubble`). Default: `outset`. Glass-only. */
    bubble?: GlassBubble
    /** Let the selection lens be dragged between destinations (the glass tabs' prop, default on). Taps always work. Glass-only. */
    draggable?: boolean
  }>(),
  { items: () => [], sections: () => [], label: 'Main', modal: true, closeOnSelect: true, title: undefined, teleport: 'body', glass: undefined, curvature: 'convex', bubble: undefined, draggable: true },
)
const open = defineModel<boolean>('open', { default: false })
const model = defineModel<string | number | null>({ default: null })
const emit = defineEmits<{
  select: [item: NavItem]
  reselect: [item: NavItem]
  close: [reason: NavigationDrawerCloseReason]
  opened: []
  closed: []
}>()
defineSlots<{
  /** Replaces the title block. */
  header?: () => unknown
  footer?: () => unknown
  icon?: (p: { item: NavItem; active: boolean }) => unknown
  /** Extra content below the destinations, inside the fixed panel. */
  default?: () => unknown
}>()

/** The resolved mode, shared with the core so the wrapper's chrome and the engine never disagree. */
const glassTint = useGlass(() => props.glass)
const glassOn = computed(() => glassTint.value !== null)
const core = ref<InstanceType<typeof WNavCore> | null>(null)
let trap: FocusTrap | null = null
let unlock: (() => void) | null = null
const scope = useThemeScope()
/* The core owns selection: it updates the model (v-model) and classifies select vs reselect BEFORE
 * these handlers run — so the wrapper mirrors the events (an `onSelect` that re-derived the kind
 * from the model read the already-synced value and turned every select into a reselect). */
const onSelect = (item: NavItem) => {
  emit('select', item)
  if (props.modal && props.closeOnSelect) close('select')
}

function close(reason: NavigationDrawerCloseReason) {
  if (!open.value) return
  open.value = false
  emit('close', reason)
}

/* ── swipe to close ── */
const panel = ref<HTMLElement | null>(null)
const dir = ref<'ltr' | 'rtl'>('ltr')
const dragX = ref(0) // signed px toward the closing edge is negative in LTR
const dragging = ref(false)
const closingSign = computed(() => (dir.value === 'rtl' ? 1 : -1)) // direction that closes
// Vertical intent = scrolling the list; let it be (the session rejects it).
const drag = createDragSession({ axis: 'x' })
/* ── the modal stack ──
 * On the shared modal stack (see WSideSheet). Stopping propagation also keeps a dialog the drawer
 * was opened from (its listener is on `document`) from closing on the same Esc. */
const token = Symbol('WNavigationDrawer')
function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing && isTopModal(token)) {
    e.preventDefault()
    e.stopPropagation()
    close('esc')
  }
}

// Source = "open AND rendered" — see WDialog: a hydrated, initially-open modal drawer renders its
// teleported panel after mount, and the focus trap must wait for it. The swipe state above must
// exist first: closing resets the drag offset.
watch(
  () => open.value && teleportReady.value,
  async (isOpen) => {
    if (!props.modal || typeof document === 'undefined') return
    if (isOpen) {
      pushModal(token)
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
      removeModal(token)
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
  removeModal(token)
  trap?.deactivate()
  unlock?.()
})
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

function onAfterEnter() {
  emit('opened')
  core.value?.measure()
}
</script>

<template>
  <nav v-if="!modal" :aria-label="label" :class="['wk-nav-drawer', 'wk-nav-drawer--standard', { 'wk-nav-drawer--glass': glassOn }]">
    <WNavCore
      v-model="model"
      ref="core"
      variant="drawer"
      :class="glassOn ? undefined : 'wk-nav-drawer__content'"
      :items="items"
      :sections="sections"
      :glass="glass"
      :tint="tint"
      :curvature="curvature"
      :bubble="bubble"
      :draggable="draggable"
      @select="onSelect"
      @reselect="(item) => emit('reselect', item)"
    >
      <template #before-list><slot name="header"><h2 v-if="title" class="wk-nav-drawer__title">{{ title }}</h2></slot></template>
      <template v-if="$slots.footer" #after-list><div class="wk-nav-drawer__footer"><slot name="footer" /></div></template>
      <template v-if="$slots.icon" #item="p"><slot name="icon" v-bind="p" /></template>
      <slot />
    </WNavCore>
  </nav>
  <Teleport v-else-if="teleportReady" :to="teleport || 'body'" :disabled="teleport === false">
    <Transition name="wk-nav-drawer" @after-enter="onAfterEnter" @after-leave="emit('closed')">
      <div
        v-if="open"
        v-bind="scope.attrs"
        :dir="dir"
        :class="['wk-nav-drawer', 'wk-nav-drawer--modal', { 'wk-nav-drawer--dragging': dragging, 'wk-nav-drawer--glass': glassOn }]"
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
          <WNavCore
            v-model="model"
            ref="core"
            variant="drawer"
            :class="glassOn ? undefined : 'wk-nav-drawer__content'"
            :items="items"
            :sections="sections"
            :glass="glass"
            :tint="tint"
            :curvature="curvature"
            :bubble="bubble"
            :draggable="draggable"
            @select="onSelect"
            @reselect="(item) => emit('reselect', item)"
          >
            <template #before-list><slot name="header"><h2 v-if="title" class="wk-nav-drawer__title">{{ title }}</h2></slot></template>
            <template v-if="$slots.footer" #after-list><div class="wk-nav-drawer__footer"><slot name="footer" /></div></template>
            <template v-if="$slots.icon" #item="p"><slot name="icon" v-bind="p" /></template>
            <slot />
          </WNavCore>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
