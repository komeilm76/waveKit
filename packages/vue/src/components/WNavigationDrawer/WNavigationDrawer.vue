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
 * Content: `items`, then labelled `sections` (M3: a divider and a headline before each group;
 * one `v-model` across all of them), then the default slot. Items with `to` render router links.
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
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { provideGlassSurface, useGlass } from '../../composables/useGlass.ts'
import { useNavLens } from '../../composables/useNavLens.ts'
import { useThemeScope } from '../../composables/useThemeScope.ts'
import WGlass from '../WGlass/WGlass.vue'
import WNavItem from '../WNavItem/WNavItem.vue'
import type { GlassPreference } from '../../context.ts'
import type { NavItem, NavSection } from '../WNavItem/types.ts'
import { useClientTeleport } from '../../composables/useClientTeleport.ts'
import { isTopModal, pushModal, removeModal } from '../../utils/modal-stack.ts'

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
    /** Liquid Glass drawer (`true` adaptive, `'dark'`); `false` opts out of the site-wide setting. */
    glass?: GlassPreference
    /** Let the selection bubble be dragged between destinations (the glass tabs' prop, default on). Taps always work. */
    draggable?: boolean
  }>(),
  { items: () => [], sections: () => [], label: 'Main', modal: true, closeOnSelect: true, title: undefined, teleport: 'body', glass: undefined, draggable: true },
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
const uid = useId()
/** Liquid Glass: a clear panel (as the rail), the travelling capsule between destinations. The
   capsule travels on y; its width is fluid CSS riding the panel (as the expanded rail's). */
const glassTint = useGlass(() => props.glass)
const contentEl = ref<HTMLElement | null>(null)
const { setLensEl, lensReady, measureLens } = useNavLens(contentEl, glassTint, {
  draggable: () => props.draggable,
  // drag the bubble: the destination nearest the capsule at release wins (sections' items included)
  onSelectIndex: (i) => {
    const flat = [...props.items, ...props.sections.flatMap((s) => s.items ?? [])]
    const it = flat[i]
    if (it && !it.disabled) onSelect(it)
  },
})
watch([model, () => props.items.length, () => props.sections.length, open], () => nextTick(measureLens))
provideGlassSurface(() => glassTint.value !== null)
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

// On the shared modal stack (see WSideSheet). Stopping propagation also keeps a dialog the drawer
// was opened from (its listener is on `document`) from closing on the same Esc.
const token = Symbol('WNavigationDrawer')
function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing && isTopModal(token)) {
    e.preventDefault()
    e.stopPropagation()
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

function onAfterEnter() {
  emit('opened')
  measureLens()
}
</script>

<template>
  <nav
    v-if="!modal"
    :aria-label="label"
    :class="['wk-nav-drawer', 'wk-nav-drawer--standard', { 'wk-nav-drawer--glass': glassTint, 'wk-nav-drawer--glass-dark': glassTint === 'dark', 'wk-nav-drawer--no-drag': glassTint && !props.draggable }]"
  >
    <WGlass
      v-if="glassTint"
      as="span"
      class="wk-glass-layer wk-glass-layer--clear"
      radius="auto"
      :bezel="16"
      :thickness="24"
      :blur="3"
      :specular="0.6"
      :tint="glassTint"
    />
    <div ref="contentEl" class="wk-nav-drawer__content">
      <!-- The selection capsule: a clear glass lens, its tint as a wash on the layer, no drop. -->
      <span v-if="glassTint" :ref="setLensEl" class="wk-nav-lens" :class="{ 'wk-nav-lens--ready': lensReady, 'wk-nav-lens--glassed': lensReady }" aria-hidden="true">
        <WGlass
          v-if="lensReady"
          as="span"
          class="wk-nav-lens__glass"
          radius="auto"
          :bezel="5"
          :thickness="12"
          :blur="0"
          :specular="0.35"
          :tint="glassTint === 'dark' ? 'dark' : 'light'"
        />
      </span>
      <slot name="header"><h2 v-if="title" class="wk-nav-drawer__title">{{ title }}</h2></slot>
      <WNavItem v-for="item in items" :key="item.value" :item="item" layout="drawer" :active="model === item.value" :glass="!!glassTint" @select="onSelect">
        <template v-if="$slots.icon" #icon="p"><slot name="icon" v-bind="p" /></template>
      </WNavItem>
      <div
        v-for="(section, i) in sections"
        :key="i"
        class="wk-nav-drawer__section"
        :role="section.label ? 'group' : undefined"
        :aria-labelledby="section.label ? `${uid}-section-${i}` : undefined"
      >
        <hr v-if="i > 0 || items.length" class="wk-nav-drawer__divider" aria-hidden="true" />
        <h3 v-if="section.label" :id="`${uid}-section-${i}`" class="wk-nav-drawer__section-label">{{ section.label }}</h3>
        <WNavItem v-for="item in section.items" :key="item.value" :item="item" layout="drawer" :active="model === item.value" :glass="!!glassTint" @select="onSelect">
          <template v-if="$slots.icon" #icon="p"><slot name="icon" v-bind="p" /></template>
        </WNavItem>
      </div>
      <slot />
      <div v-if="$slots.footer" class="wk-nav-drawer__footer"><slot name="footer" /></div>
    </div>
  </nav>
  <Teleport v-else-if="teleportReady" :to="teleport || 'body'" :disabled="teleport === false">
    <Transition name="wk-nav-drawer" @after-enter="onAfterEnter" @after-leave="emit('closed')">
      <div
        v-if="open"
        v-bind="scope.attrs"
        :dir="dir"
        :class="['wk-nav-drawer', 'wk-nav-drawer--modal', { 'wk-nav-drawer--dragging': dragging, 'wk-nav-drawer--glass': glassTint, 'wk-nav-drawer--glass-dark': glassTint === 'dark', 'wk-nav-drawer--no-drag': glassTint && !props.draggable }]"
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
          <WGlass
            v-if="glassTint"
            as="span"
            class="wk-glass-layer wk-glass-layer--clear"
            radius="auto"
            :bezel="16"
            :thickness="24"
            :blur="3"
            :specular="0.6"
            :tint="glassTint"
          />
          <nav ref="contentEl" :aria-label="label" class="wk-nav-drawer__content">
            <span v-if="glassTint" :ref="setLensEl" class="wk-nav-lens" :class="{ 'wk-nav-lens--ready': lensReady, 'wk-nav-lens--glassed': lensReady }" aria-hidden="true">
              <WGlass
                v-if="lensReady"
                as="span"
                class="wk-nav-lens__glass"
                radius="auto"
                :bezel="5"
                :thickness="12"
                :blur="0"
                :specular="0.35"
                :tint="glassTint === 'dark' ? 'dark' : 'light'"
              />
            </span>
            <slot name="header"><h2 v-if="title" class="wk-nav-drawer__title">{{ title }}</h2></slot>
            <WNavItem v-for="item in items" :key="item.value" :item="item" layout="drawer" :active="model === item.value" :glass="!!glassTint" @select="onSelect">
              <template v-if="$slots.icon" #icon="p"><slot name="icon" v-bind="p" /></template>
            </WNavItem>
            <div
              v-for="(section, i) in sections"
              :key="i"
              class="wk-nav-drawer__section"
              :role="section.label ? 'group' : undefined"
              :aria-labelledby="section.label ? `${uid}-section-${i}` : undefined"
            >
              <hr v-if="i > 0 || items.length" class="wk-nav-drawer__divider" aria-hidden="true" />
              <h3 v-if="section.label" :id="`${uid}-section-${i}`" class="wk-nav-drawer__section-label">{{ section.label }}</h3>
              <WNavItem v-for="item in section.items" :key="item.value" :item="item" layout="drawer" :active="model === item.value" :glass="!!glassTint" @select="onSelect">
                <template v-if="$slots.icon" #icon="p"><slot name="icon" v-bind="p" /></template>
              </WNavItem>
            </div>
            <slot />
            <div v-if="$slots.footer" class="wk-nav-drawer__footer"><slot name="footer" /></div>
          </nav>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
