<script setup lang="ts">
/**
 * WSideSheet — M3 side sheet: secondary content (filters, details, settings) anchored to the
 * inline-end edge (or `side="start"`).
 *
 *  - **Standard** (`modal=false`): part of the layout, an `<aside>` beside the main content. Opening
 *    and closing animates its width, so the content reflows smoothly; closed, it is invisible to
 *    everyone (`visibility: hidden`: no focus, no screen reader) and keeps its state.
 *  - **Modal** (default): over a scrim, with WAI-ARIA modal dialog semantics — focus trap and
 *    restore, scroll lock, Esc, scrim click. Swipe toward its edge to close (follows the finger,
 *    closes on distance or a flick, rubber-bands when pulled inward). `detached` floats it with a
 *    margin and rounded corners all round.
 *  - `modal="auto"`: modal in compact and medium windows, standard from expanded up (M3 guidance).
 *  - Header: optional back button (`show-back`, emits `back` — for multi-step sheets), title and a
 *    close button. The `actions` slot is a footer under a divider (e.g. Apply / Cancel).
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
import { rescueFocus } from '../../utils/focus.ts'
import { useClientTeleport } from '../../composables/useClientTeleport.ts'
import { isTopModal, pushModal, removeModal } from '../../utils/modal-stack.ts'
import { useThemeScope } from '../../composables/useThemeScope.ts'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'
import WButton from '../WButton/WButton.vue'

/** Same vocabulary as WDialog: `'backdrop'` is a scrim click, `'drag'` a swipe-to-dismiss. */
export type SideSheetCloseReason = 'esc' | 'backdrop' | 'drag' | 'close-button' | 'action'

defineOptions({ name: 'WSideSheet' })

const teleportReady = useClientTeleport()

const props = withDefaults(
  defineProps<{
    title?: string
    modal?: boolean | 'auto'
    side?: 'start' | 'end'
    /** Modal only: float with a 16 px margin and rounded corners on every side. */
    detached?: boolean
    /** Sheet width in px (M3: 256–400; capped to leave 56 px of the window visible when modal). */
    width?: number
    showBack?: boolean
    backLabel?: string
    hideClose?: boolean
    closeLabel?: string
    /** Accessible name when there is no `title`. */
    label?: string
    teleport?: string | false
  }>(),
  {
    title: undefined,
    modal: true,
    side: 'end',
    detached: false,
    width: 360,
    showBack: false,
    backLabel: 'Back',
    hideClose: false,
    closeLabel: 'Close',
    label: undefined,
    teleport: 'body',
  },
)
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{
  close: [reason: SideSheetCloseReason]
  back: []
  /** Modal only: the enter transition finished (like WDialog). */
  opened: []
  /** Modal only: the leave transition finished and the sheet is gone from the DOM. */
  closed: []
}>()
defineSlots<{
  default?: (p: { close: (reason?: SideSheetCloseReason) => void }) => unknown
  title?: () => unknown
  actions?: (p: { close: (reason?: SideSheetCloseReason) => void }) => unknown
}>()

const titleId = `wk-side-sheet-${useId()}`
const sizeClass = useWindowSizeClass()
const isModal = computed(() => (props.modal === 'auto' ? sizeClass.value === 'compact' || sizeClass.value === 'medium' : props.modal))
const scope = useThemeScope()
const panel = ref<HTMLElement | null>(null)
const dir = ref<'ltr' | 'rtl'>('ltr')
const dragX = ref(0)
const dragging = ref(false)
let trap: FocusTrap | null = null
let unlock: (() => void) | null = null

/** Standard sheet: what had focus when it opened (a modal sheet's focus trap restores its own). */
let opener: HTMLElement | null = null
const aside = ref<HTMLElement | null>(null)
watch(open, (isOpen) => {
  if (typeof document === 'undefined') return
  if (isOpen) opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  // A standard sheet hides in place (`visibility: hidden`): focus inside it would drop to <body>.
  else if (!isModal.value) rescueFocus(aside.value, opener)
})
function close(reason: SideSheetCloseReason = 'action') {
  if (!open.value) return
  open.value = false
  emit('close', reason)
}
// On the shared modal stack: a dialog or alert declared inside the sheet (teleport off) bubbles its
// Esc through the panel, and must close alone — not take the sheet with it.
const token = Symbol('WSideSheet')
function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing && isModal.value && isTopModal(token)) {
    e.preventDefault()
    e.stopPropagation()
    close('esc')
  }
}

watch(
  () => open.value && isModal.value && teleportReady.value,
  async (on) => {
    if (typeof document === 'undefined') return
    if (on) {
      pushModal(token)
      dir.value = getDirection(document.activeElement)
      unlock = lockScroll()
      await nextTick()
      if (panel.value) {
        trap = createFocusTrap(panel.value)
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

/* ── swipe toward the edge to close (modal) ── */
// The closing direction: toward the sheet's own edge (end = right in LTR, left in RTL).
const closingSign = computed(() => ((props.side === 'end') !== (dir.value === 'rtl') ? 1 : -1))
const drag = createDragSession({ axis: 'x' })
function onPointerDown(e: PointerEvent) {
  if (e.button > 0) return
  // Controls that own horizontal drags (sliders, text selection in fields) keep them.
  if ((e.target as Element).closest('input, textarea, select, [contenteditable], [role="slider"], [data-wk-no-swipe]')) return
  drag.start(e)
}
function onPointerMove(e: PointerEvent) {
  const m = drag.move(e)
  if (m?.phase !== 'dragging') return
  if (m.started) (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  dragging.value = true
  const toward = m.delta * closingSign.value
  dragX.value = toward >= 0 ? m.delta : rubberBand(toward) * closingSign.value
}
function onPointerCancel(e: PointerEvent) {
  if (!drag.cancel(e)) return
  dragging.value = false
  dragX.value = 0
}
function onPointerUp(e: PointerEvent) {
  const release = drag.end(e)
  if (!release) return
  dragging.value = false
  suppressNextClick(panel.value)
  const distance = dragX.value * closingSign.value
  const width = panel.value?.offsetWidth || props.width
  if (distance > 0 && shouldDismiss(distance, width, release.velocity * closingSign.value)) close('drag')
  else dragX.value = 0
}
</script>

<template>
  <!-- Standard: in the layout -->
  <aside
    v-if="!isModal"
    ref="aside"
    :class="['wk-side-sheet', 'wk-side-sheet--standard', `wk-side-sheet--${side}`, { 'wk-side-sheet--open': open }]"
    :style="{ '--_w': `${width}px` }"
    :aria-labelledby="title || $slots.title ? titleId : undefined"
    :aria-label="title || $slots.title ? undefined : label"
  >
    <div class="wk-side-sheet__panel">
      <header v-if="title || $slots.title || showBack || !hideClose" class="wk-side-sheet__header">
        <WButton v-if="showBack" class="wk-side-sheet__back" variant="text" color="neutral" icon :aria-label="backLabel" @click="emit('back')">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><path d="m7.83 13 5.6 5.6L12 20l-8-8 8-8 1.43 1.4-5.6 5.6H20v2Z" /></svg>
        </WButton>
        <h2 v-if="title || $slots.title" :id="titleId" class="wk-side-sheet__title"><slot name="title">{{ title }}</slot></h2>
        <WButton v-if="!hideClose" class="wk-side-sheet__close" variant="text" color="neutral" icon :aria-label="closeLabel" @click="close('close-button')">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" /></svg>
        </WButton>
      </header>
      <div class="wk-side-sheet__body"><slot :close="close" /></div>
      <footer v-if="$slots.actions" class="wk-side-sheet__actions"><slot name="actions" :close="close" /></footer>
    </div>
  </aside>

  <!-- Modal: over a scrim -->
  <Teleport v-else-if="teleportReady" :to="teleport || 'body'" :disabled="teleport === false">
    <Transition name="wk-side-sheet" @after-enter="emit('opened')" @after-leave="emit('closed')">
      <div
        v-if="open"
        v-bind="scope.attrs"
        :dir="dir"
        :class="['wk-side-sheet', 'wk-side-sheet--modal', `wk-side-sheet--${side}`, { 'wk-side-sheet--detached': detached, 'wk-side-sheet--dragging': dragging }]"
        :style="[scope.style, { '--_w': `${width}px`, '--_drag': `${dragX}px` }]"
      >
        <div class="wk-side-sheet__scrim" aria-hidden="true" @click="close('backdrop')" />
        <div
          ref="panel"
          class="wk-side-sheet__panel"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="title || $slots.title ? titleId : undefined"
          :aria-label="title || $slots.title ? undefined : label"
          tabindex="-1"
          @keydown="onKeydown"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerCancel"
          @lostpointercapture.self="onPointerCancel"
        >
          <header v-if="title || $slots.title || showBack || !hideClose" class="wk-side-sheet__header">
            <WButton v-if="showBack" class="wk-side-sheet__back" variant="text" color="neutral" icon :aria-label="backLabel" @click="emit('back')">
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><path d="m7.83 13 5.6 5.6L12 20l-8-8 8-8 1.43 1.4-5.6 5.6H20v2Z" /></svg>
            </WButton>
            <h2 v-if="title || $slots.title" :id="titleId" class="wk-side-sheet__title"><slot name="title">{{ title }}</slot></h2>
            <WButton v-if="!hideClose" class="wk-side-sheet__close" variant="text" color="neutral" icon :aria-label="closeLabel" @click="close('close-button')">
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" /></svg>
            </WButton>
          </header>
          <div class="wk-side-sheet__body"><slot :close="close" /></div>
          <footer v-if="$slots.actions" class="wk-side-sheet__actions"><slot name="actions" :close="close" /></footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
