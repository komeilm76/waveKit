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
 * - `fullscreen` (M3 full-screen dialog, for tasks with forms): fills the window edge to edge, no
 *   corners, no elevation; a 56 px header holds the close icon (first, the only navigation), the
 *   title and the `confirm` slot (e.g. "Save") at the end. The header tints when the body scrolls.
 *   `'compact'` = full screen in compact windows only, a basic dialog elsewhere (M3's guidance);
 *   there the `confirm` slot moves to the end of the actions row. A full-screen dialog has no
 *   bottom actions row in M3 (its close icon is the cancel): the `actions` slot gets `fullscreen`,
 *   so a dismiss-only "Cancel" can render `v-if="!fullscreen"` and appear in the basic layout only.
 * - **Liquid Glass** (`glass`, or the site-wide `glass` setting): a thick glass layer behind the
 *   panel's content (`'dark'`: white text). The dialog is a layer of its own, so it follows the
 *   site-wide setting even when opened from inside another glass surface; its content does not
 *   (no glass inside glass). The panel fades its children, not itself: an ancestor with opacity
 *   below 1 would stop the glass refracting. The basic, `size="full"` and sheet layouts are glass;
 *   the full-screen layout is opaque (edge to edge it is the content layer, as an iOS 26 sheet at
 *   full height).
 * - `beforeClose(reason)`: return `false` (or a promise of it) to keep the dialog open, e.g. to ask
 *   "Discard changes?" in a nested dialog first.
 */
import { shallowRef } from 'vue'

export type DialogCloseReason = 'esc' | 'backdrop' | 'drag' | 'close-button' | 'action'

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
import { useWaveKit, type GlassPreference } from '../../context.ts'
import { useGlass } from '../../composables/useGlass.ts'
import { GlassSurface } from '../../utils/GlassSurface.ts'
import WGlass from '../WGlass/WGlass.vue'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'
import { useThemeScope } from '../../composables/useThemeScope.ts'
import WButton from '../WButton/WButton.vue'
import { useClientTeleport } from '../../composables/useClientTeleport.ts'
import { isTopModal, pushModal, removeModal } from '../../utils/modal-stack.ts'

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
    /** Liquid Glass panel: `true` adaptive, `'dark'` (white text), `false` to opt out of the site-wide setting. */
    glass?: GlassPreference
    /** Teleport target. `false` renders in place. */
    teleport?: string | false
    /** M3 full-screen dialog: `true` always, `'compact'` only in compact windows (a basic dialog elsewhere). */
    fullscreen?: boolean | 'compact'
    /** Runs before the dialog closes itself (any reason). Return `false` to keep it open. */
    beforeClose?: (reason: DialogCloseReason) => boolean | void | Promise<boolean | void>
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
    fullscreen: false,
    beforeClose: undefined,
    glass: undefined,
  },
)
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ close: [reason: DialogCloseReason]; opened: []; closed: [] }>()
defineSlots<{
  activator?: (p: { props: Record<string, unknown>; open: boolean }) => unknown
  default?: (p: { close: (reason?: DialogCloseReason) => void }) => unknown
  title?: () => unknown
  /** `fullscreen`: whether the full-screen layout is showing (its header close icon is the cancel). */
  actions?: (p: { close: (reason?: DialogCloseReason) => void; fullscreen: boolean }) => unknown
  /** The confirming action ("Save", "Send"): in the full-screen header, else last in the actions row. */
  confirm?: (p: { close: (reason?: DialogCloseReason) => void }) => unknown
}>()

const config = useWaveKit()
const glassTint = useGlass(() => props.glass, { layer: true })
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

const isFull = computed(() => props.fullscreen === true || (props.fullscreen === 'compact' && sizeClass.value === 'compact'))
// A full-screen dialog is never a sheet (it already covers the window).
const asSheet = computed(() => !isFull.value && (props.sheet === 'always' || (props.sheet === 'auto' && sizeClass.value === 'compact')))
/**
 * The panel's material: the glass, except in the full-screen layout. Edge to edge, the dialog is the
 * content layer itself (as an iOS 26 sheet turns opaque at full height, and as WSearch's full-screen
 * view): opaque, so its controls follow the site setting as they would on the page.
 */
const panelGlass = computed(() => (isFull.value ? null : glassTint.value))
/** The body has scrolled: the full-screen header takes its on-scroll colour and elevation. */
const scrolled = ref(false)
function onBodyScroll(e: Event) {
  scrolled.value = (e.target as HTMLElement).scrollTop > 0
}
const durations = computed(() => {
  if (reduced.value) return { enter: 150, leave: 120 }
  const spring = getSpring(asSheet.value || isFull.value ? 'default-spatial' : 'fast-spatial', config.motion)
  return { enter: Math.round(settleTime(spring) * 1000), leave: 200 }
})

let trap: FocusTrap | null = null
let unlock: (() => void) | null = null

let deciding = false
/** Close for `reason`, unless `beforeClose` vetoes it. Resolves to whether the dialog closed. */
async function close(reason: DialogCloseReason = 'action'): Promise<boolean> {
  if (!open.value || deciding) return false
  if (props.beforeClose) {
    let verdict = props.beforeClose(reason)
    if (verdict instanceof Promise) {
      // One decision at a time: a second Esc while "Discard changes?" is showing must not stack another.
      deciding = true
      try {
        verdict = await verdict
      } finally {
        deciding = false
      }
    }
    if (verdict === false || !open.value) return false
  }
  open.value = false
  emit('close', reason)
  return true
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
  if (e.key !== 'Escape' || e.isComposing || !isTopModal(token)) return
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
      pushModal(token)
      unlock = lockScroll()
      document.addEventListener('keydown', onKeydown)
      await nextTick()
      if (panel.value) {
        trap = createFocusTrap(panel.value)
        trap.activate()
      }
    } else {
      removeModal(token)
      document.removeEventListener('keydown', onKeydown)
      trap?.deactivate()
      trap = null
      unlock?.()
      unlock = null
      dragY.value = 0
      scrolled.value = false
    }
  },
  { immediate: true, flush: 'post' },
)

onBeforeUnmount(() => {
  removeModal(token)
  if (typeof document !== 'undefined') document.removeEventListener('keydown', onKeydown)
  trap?.deactivate()
  unlock?.()
})

/* Grow from the tap/click point for centred dialogs */
function onEnter(el: Element) {
  const p = lastPointer.value
  const node = (el as HTMLElement).querySelector<HTMLElement>('.wk-dialog__panel')
  if (!node || asSheet.value || isFull.value) return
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
    // A vetoed close (beforeClose) springs the sheet back.
    void close('drag').then((closed) => {
      if (!closed) dragY.value = 0
    })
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
  <!-- The surface rule reaches the panel only, not the activator (it sits on the page). -->
  <GlassSurface :on="panelGlass !== null">
  <Teleport v-if="teleportReady" :to="teleport || 'body'" :disabled="teleport === false">
    <Transition
      :name="asSheet ? 'wk-dialog-sheet' : isFull ? 'wk-dialog-full' : 'wk-dialog'"
      :duration="durations"
      @enter="onEnter"
      @after-enter="emit('opened')"
      @after-leave="emit('closed')"
    >
      <div
        v-if="open"
        v-bind="scope.attrs"
        :dir="dir"
        :class="['wk-dialog', { 'wk-dialog--sheet': asSheet, 'wk-dialog--dragging': dragging, 'wk-dialog--fullscreen': isFull }]"
        :style="[scope.style, { '--_drag': `${dragY}px`, '--_enter': `${durations.enter}ms`, '--_leave': `${durations.leave}ms` }]"
      >
        <div class="wk-dialog__scrim" aria-hidden="true" @click="onBackdrop" />
        <div
          ref="panel"
          v-bind="$attrs"
          :class="[
            'wk-dialog__panel',
            `wk-dialog__panel--${size}`,
            {
              'wk-dialog__panel--glass': panelGlass,
              'wk-dialog__panel--glass-dark': panelGlass === 'dark',
              'wk-dialog__panel--bounce': bouncing,
              'wk-dialog__panel--fullscreen': isFull,
              'wk-dialog__panel--scrolled': isFull && scrolled,
            },
          ]"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="title || $slots.title ? titleId : undefined"
          :aria-describedby="description ? descId : undefined"
          tabindex="-1"
          @animationend="bouncing = false"
        >
          <WGlass v-if="panelGlass" as="span" class="wk-glass-layer wk-glass-layer--thick" radius="auto" :bezel="24" :thickness="40" :blur="8" :specular="0.6" :tint="panelGlass" />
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
            v-if="title || $slots.title || !hideClose || (isFull && $slots.confirm)"
            class="wk-dialog__header"
            @pointerdown="onDragStart"
            @pointermove="onDragMove"
            @pointerup="onDragEnd"
            @pointercancel="onDragCancel"
            @lostpointercapture.self="onDragCancel"
          >
            <WButton
              v-if="!hideClose && isFull"
              class="wk-dialog__close wk-dialog__close--start"
              variant="text"
              color="secondary"
              size="md"
              icon
              :aria-label="closeLabel"
              @click="close('close-button')"
            >
              <template #leading>
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" /></svg>
              </template>
            </WButton>
            <h2 v-if="title || $slots.title" :id="titleId" class="wk-dialog__title"><slot name="title">{{ title }}</slot></h2>
            <WButton
              v-if="!hideClose && !isFull"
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
            <div v-if="isFull && $slots.confirm" class="wk-dialog__confirm"><slot name="confirm" :close="close" /></div>
          </header>
          <p v-if="description" :id="descId" class="wk-dialog__description">{{ description }}</p>
          <div v-if="$slots.default" class="wk-dialog__body" @scroll.passive="onBodyScroll"><slot :close="close" /></div>
          <footer v-if="$slots.actions || (!isFull && $slots.confirm)" class="wk-dialog__actions">
            <slot name="actions" :close="close" :fullscreen="isFull" />
            <slot v-if="!isFull" name="confirm" :close="close" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
  </GlassSurface>
</template>
