<script lang="ts">
/**
 * WDialog — modal dialog that adapts to the device.
 *
 * - expanded/medium windows: centred dialog that grows *from the point the user tapped*
 *   (spatial continuity), with a spatial spring.
 * - compact windows (phones): bottom sheet with a grab handle and drag-to-dismiss
 *   (distance OR flick velocity), rubber-banding when dragged upward.
 * - WAI-ARIA dialog pattern: role="dialog", aria-modal, labelled/described, focus trap,
 *   focus restore, Esc to close (top-most dialog only), body scroll lock without layout shift.
 * - `persistent`: outside click / Esc gives a gentle "nope" pulse instead of closing.
 */
import { shallowRef } from 'vue'

export type DialogCloseReason = 'esc' | 'backdrop' | 'drag' | 'close-button' | 'action'

/** Open dialogs, top-most last — only the top one reacts to Esc. Symbols, not ids: ids can
 *  collide when several Vue apps share a page. */
const stack: symbol[] = []
/** Last pointer-down position on the page — centred dialogs grow from here. */
const lastPointer = shallowRef<{ x: number; y: number; t: number } | null>(null)
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (e) => (lastPointer.value = { x: e.clientX, y: e.clientY, t: performance.now() }), {
    capture: true,
    passive: true,
  })
}
</script>

<script setup lang="ts">
import {
  createDragSession,
  createFocusTrap,
  getDirection,
  getSpring,
  lockScroll,
  rubberBand,
  settleTime,
  shouldDismiss,
  suppressNextClick,
  type FocusTrap,
} from '@wavekit/core'
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useWaveKit } from '../../context.ts'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'
import { useThemeScope } from '../../composables/useThemeScope.ts'
import WButton from '../WButton/WButton.vue'
import { useClientTeleport } from '../../composables/useClientTeleport.ts'

defineOptions({ name: 'WDialog', inheritAttrs: false })

// Teleported content renders client-side only (see useClientTeleport: SSR hydration).
const teleportReady = useClientTeleport()

const props = withDefaults(
  defineProps<{
    title?: string
    description?: string
    persistent?: boolean
    size?: 'sm' | 'md' | 'lg' | 'full'
    /** `auto` = bottom sheet on compact (phone) windows. */
    sheet?: 'auto' | 'always' | 'never'
    closeOnEsc?: boolean
    closeOnBackdrop?: boolean
    hideClose?: boolean
    closeLabel?: string
    glass?: boolean
    /** Teleport target. `false` renders in place. */
    teleport?: string | false
  }>(),
  {
    size: 'md',
    sheet: 'auto',
    closeOnEsc: true,
    closeOnBackdrop: true,
    closeLabel: 'Close',
    teleport: 'body',
    title: undefined,
    description: undefined,
  },
)
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ close: [reason: DialogCloseReason]; opened: []; closed: [] }>()
defineSlots<{
  activator?: (p: { props: Record<string, unknown>; open: boolean }) => unknown
  default?: (p: { close: (reason?: DialogCloseReason) => void }) => unknown
  title?: () => unknown
  actions?: (p: { close: (reason?: DialogCloseReason) => void }) => unknown
}>()

const config = useWaveKit()
const reduced = useReducedMotion()
const sizeClass = useWindowSizeClass()
const scope = useThemeScope()
const uid = useId()
const token = Symbol('wk-dialog')
const titleId = `wk-dialog-title-${uid}`
const descId = `wk-dialog-desc-${uid}`
const panel = ref<HTMLElement | null>(null)
const bouncing = ref(false)
const dragging = ref(false)
const dragY = ref(0)

const asSheet = computed(() => props.sheet === 'always' || (props.sheet === 'auto' && sizeClass.value === 'compact'))
const durations = computed(() => {
  if (reduced.value) return { enter: 150, leave: 120 }
  const spring = getSpring(asSheet.value ? 'default-spatial' : 'fast-spatial', config.motion)
  return { enter: Math.round(settleTime(spring) * 1000), leave: 200 }
})

let trap: FocusTrap | null = null
let unlock: (() => void) | null = null

function close(reason: DialogCloseReason = 'action') {
  if (!open.value) return
  open.value = false
  emit('close', reason)
}

function rejectClose() {
  bouncing.value = false
  void nextTick(() => (bouncing.value = true))
}

function onBackdrop() {
  if (props.persistent || !props.closeOnBackdrop) return rejectClose()
  close('backdrop')
}

function onKeydown(e: KeyboardEvent) {
  // Esc while an input method composes in a field cancels the composition, not the dialog.
  if (e.key !== 'Escape' || e.isComposing || stack[stack.length - 1] !== token) return
  e.stopPropagation()
  if (props.persistent || !props.closeOnEsc) return rejectClose()
  close('esc')
}

// Teleported to <body>: keep the writing direction of where the dialog is declared. The fragment's
// start anchor stays in that container. Focus is only the fallback (before mount): it is
// unreliable — Safari does not focus a clicked button (activeElement is <body>), and a field
// opening its own sheet may be a dir="ltr" input (digits, e-mail) inside an RTL page.
const instance = getCurrentInstance()
const dir = ref<'ltr' | 'rtl'>('ltr')
function readDirection() {
  if (typeof document === 'undefined') return
  const host = (instance?.subTree?.el as Node | null | undefined)?.parentElement
  dir.value = getDirection(host?.isConnected ? host : document.activeElement)
}
watch(open, (isOpen) => isOpen && readDirection(), { immediate: true })
onMounted(() => open.value && readDirection())

// Source = "open AND rendered": when hydrating an initially-open dialog, the teleported panel only
// renders after mount (useClientTeleport), and the focus trap must wait for it.
watch(
  () => open.value && teleportReady.value,
  async (isOpen) => {
    // Immediate watchers also run during SSR, where there is no document (and nothing to manage).
    if (typeof document === 'undefined') return
    if (isOpen) {
      stack.push(token)
      unlock = lockScroll()
      document.addEventListener('keydown', onKeydown)
      await nextTick()
      if (panel.value) {
        trap = createFocusTrap(panel.value)
        trap.activate()
      }
    } else {
      const i = stack.indexOf(token)
      if (i >= 0) stack.splice(i, 1)
      document.removeEventListener('keydown', onKeydown)
      trap?.deactivate()
      trap = null
      unlock?.()
      unlock = null
      dragY.value = 0
    }
  },
  { immediate: true, flush: 'post' },
)

onBeforeUnmount(() => {
  if (open.value) {
    const i = stack.indexOf(token)
    if (i >= 0) stack.splice(i, 1)
  }
  if (typeof document !== 'undefined') document.removeEventListener('keydown', onKeydown)
  trap?.deactivate()
  unlock?.()
})

/* Grow from the tap/click point for centred dialogs */
function onEnter(el: Element) {
  const p = lastPointer.value
  const node = (el as HTMLElement).querySelector<HTMLElement>('.wk-dialog__panel')
  if (!node || asSheet.value) return
  if (p && performance.now() - p.t < 1500) {
    node.style.transformOrigin = `${p.x - node.offsetLeft}px ${p.y - node.offsetTop}px`
  } else {
    node.style.transformOrigin = ''
  }
}

/* ── drag to dismiss (sheet) ── */
// The grabber and header are drag handles (`touch-action: pinch-zoom`): only vertical travel counts.
const drag = createDragSession({ axis: 'y', crossAxis: 'free' })
function onDragStart(e: PointerEvent) {
  if (!asSheet.value || e.button > 0) return
  // Controls in the header (the close button) keep their click: capturing the pointer on the header
  // retargets the click to the header, which broke the close button for mouse and pen.
  if ((e.target as Element).closest('button, a, input, select, textarea, [role="button"]')) return
  drag.start(e)
}
function onDragMove(e: PointerEvent) {
  const m = drag.move(e)
  if (m?.phase !== 'dragging') return
  // Capture only once it is really a drag, so a plain press never retargets a click.
  if (m.started) (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  const dy = m.delta
  dragging.value = true
  // Rubber band upward: resistance grows the further you pull.
  dragY.value = dy >= 0 ? dy : rubberBand(dy)
}
/** pointercancel / lostpointercapture: the gesture was taken away (scroll takeover, capture lost) —
 * snap back and never commit. lostpointercapture also follows every pointerup, when this is a no-op. */
function onDragCancel(e: PointerEvent) {
  if (!drag.cancel(e)) return
  dragging.value = false
  dragY.value = 0
}
function onDragEnd(e: PointerEvent) {
  const release = drag.end(e)
  if (!release) return
  dragging.value = false
  suppressNextClick(e.currentTarget)
  const height = panel.value?.offsetHeight ?? 400
  // Shared thresholds (core/dom/gesture.ts): > 30 % of the height or a > 0.6 px/ms flick.
  if (!props.persistent && dragY.value > 0 && shouldDismiss(dragY.value, height, release.velocity)) {
    close('drag')
  } else {
    dragY.value = 0
  }
}

const activatorProps = computed(() => ({
  onClick: () => (open.value = true),
  'aria-haspopup': 'dialog',
  'aria-expanded': open.value ? 'true' : 'false',
}))
</script>

<template>
  <slot name="activator" :props="activatorProps" :open="open" />
  <Teleport v-if="teleportReady" :to="teleport || 'body'" :disabled="teleport === false">
    <Transition
      :name="asSheet ? 'wk-dialog-sheet' : 'wk-dialog'"
      :duration="durations"
      @enter="onEnter"
      @after-enter="emit('opened')"
      @after-leave="emit('closed')"
    >
      <div
        v-if="open"
        v-bind="scope.attrs"
        :dir="dir"
        :class="['wk-dialog', { 'wk-dialog--sheet': asSheet, 'wk-dialog--dragging': dragging }]"
        :style="[scope.style, { '--_drag': `${dragY}px`, '--_enter': `${durations.enter}ms`, '--_leave': `${durations.leave}ms` }]"
      >
        <div class="wk-dialog__scrim" aria-hidden="true" @click="onBackdrop" />
        <div
          ref="panel"
          v-bind="$attrs"
          :class="[
            'wk-dialog__panel',
            `wk-dialog__panel--${size}`,
            { 'wk-dialog__panel--glass': glass, 'wk-dialog__panel--bounce': bouncing },
          ]"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="title || $slots.title ? titleId : undefined"
          :aria-describedby="description ? descId : undefined"
          tabindex="-1"
          @animationend="bouncing = false"
        >
          <div
            v-if="asSheet"
            class="wk-dialog__grabber"
            aria-hidden="true"
            @pointerdown="onDragStart"
            @pointermove="onDragMove"
            @pointerup="onDragEnd"
            @pointercancel="onDragCancel"
            @lostpointercapture.self="onDragCancel"
          >
            <span />
          </div>
          <header
            v-if="title || $slots.title || !hideClose"
            class="wk-dialog__header"
            @pointerdown="onDragStart"
            @pointermove="onDragMove"
            @pointerup="onDragEnd"
            @pointercancel="onDragCancel"
            @lostpointercapture.self="onDragCancel"
          >
            <h2 v-if="title || $slots.title" :id="titleId" class="wk-dialog__title"><slot name="title">{{ title }}</slot></h2>
            <WButton
              v-if="!hideClose"
              class="wk-dialog__close"
              variant="text"
              color="secondary"
              size="sm"
              icon
              :aria-label="closeLabel"
              @click="close('close-button')"
            >
              <template #leading>
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" /></svg>
              </template>
            </WButton>
          </header>
          <p v-if="description" :id="descId" class="wk-dialog__description">{{ description }}</p>
          <div v-if="$slots.default" class="wk-dialog__body"><slot :close="close" /></div>
          <footer v-if="$slots.actions" class="wk-dialog__actions"><slot name="actions" :close="close" /></footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
