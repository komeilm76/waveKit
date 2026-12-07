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
  DRAG_START_THRESHOLD,
  createFocusTrap,
  createVelocityTracker,
  getDirection,
  getSpring,
  lockScroll,
  rubberBand,
  settleTime,
  shouldDismiss,
  type FocusTrap,
} from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useWaveKit } from '../../context.ts'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'
import { useThemeScope } from '../../composables/useThemeScope.ts'
import WButton from '../WButton/WButton.vue'

defineOptions({ name: 'WDialog', inheritAttrs: false })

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
  if (e.key !== 'Escape' || stack[stack.length - 1] !== token) return
  e.stopPropagation()
  if (props.persistent || !props.closeOnEsc) return rejectClose()
  close('esc')
}

// Teleported to <body>: keep the writing direction of where the dialog was opened from.
const dir = ref<'ltr' | 'rtl'>('ltr')
watch(
  open,
  (isOpen) => {
    if (isOpen && typeof document !== 'undefined') dir.value = getDirection(document.activeElement)
  },
  { immediate: true },
)

watch(
  open,
  async (isOpen) => {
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
  document.removeEventListener('keydown', onKeydown)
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
let drag: { startY: number; id: number } | null = null
const velocity = createVelocityTracker()
function onDragStart(e: PointerEvent) {
  if (!asSheet.value || e.button > 0) return
  drag = { startY: e.clientY, id: e.pointerId }
  velocity.reset()
  velocity.add(e.clientY, e.timeStamp)
  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
}
function onDragMove(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  const dy = e.clientY - drag.startY
  velocity.add(e.clientY, e.timeStamp)
  if (!dragging.value && Math.abs(dy) < DRAG_START_THRESHOLD) return
  dragging.value = true
  // Rubber band upward: resistance grows the further you pull.
  dragY.value = dy >= 0 ? dy : rubberBand(dy)
}
function onDragEnd() {
  if (!drag) return
  drag = null
  if (!dragging.value) return
  dragging.value = false
  const height = panel.value?.offsetHeight ?? 400
  // Shared thresholds (core/dom/gesture.ts): > 30 % of the height or a > 0.6 px/ms flick.
  if (!props.persistent && dragY.value > 0 && shouldDismiss(dragY.value, height, velocity.velocity())) {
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
  <Teleport :to="teleport || 'body'" :disabled="teleport === false">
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
            @pointercancel="onDragEnd"
          >
            <span />
          </div>
          <header
            v-if="title || $slots.title || !hideClose"
            class="wk-dialog__header"
            @pointerdown="onDragStart"
            @pointermove="onDragMove"
            @pointerup="onDragEnd"
            @pointercancel="onDragEnd"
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

<style>
@layer wavekit.components {
  .wk-dialog {
    position: fixed;
    inset: 0;
    z-index: var(--wk-z-modal);
    display: grid;
    place-items: center;
    padding: 24px;
    font-family: var(--wk-font-sans);
  }
  .wk-dialog__scrim {
    position: absolute;
    inset: 0;
    background-color: color-mix(in oklab, var(--wk-color-scrim) 40%, transparent);
    backdrop-filter: blur(2px);
    -webkit-backdrop-filter: blur(2px);
  }
  .wk-dialog__panel {
    position: relative;
    display: flex;
    flex-direction: column;
    inline-size: min(100%, var(--_w, 560px));
    max-block-size: min(100%, 90dvh);
    border-radius: var(--wk-radius-xl);
    background-color: var(--wk-color-surface-container-high);
    color: var(--wk-color-on-surface);
    box-shadow: var(--wk-elevation-3);
    outline: none;
    overflow: hidden;
  }
  .wk-dialog__panel--sm { --_w: 400px; }
  .wk-dialog__panel--lg { --_w: 800px; }
  .wk-dialog__panel--full { --_w: 100%; block-size: 100%; max-block-size: 100%; border-radius: var(--wk-radius-lg); }
  .wk-dialog__panel--glass {
    background-color: color-mix(in oklab, var(--wk-color-surface-container-high) 55%, transparent);
    backdrop-filter: blur(var(--wk-blur-lg)) saturate(180%);
    -webkit-backdrop-filter: blur(var(--wk-blur-lg)) saturate(180%);
    border: 1px solid color-mix(in oklab, white 30%, transparent);
  }
  .wk-dialog__header {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 24px 16px 0 24px;
  }
  .wk-dialog__title {
    flex: 1;
    margin: 0;
    font-size: var(--wk-type-headline-sm-size);
    line-height: var(--wk-type-headline-sm-line-height);
    font-weight: var(--wk-type-headline-sm-weight);
  }
  .wk-dialog__close { margin-inline-start: auto; }
  .wk-dialog__description {
    margin: 8px 24px 0;
    color: var(--wk-color-on-surface-variant);
    font-size: var(--wk-type-body-md-size);
    line-height: var(--wk-type-body-md-line-height);
  }
  .wk-dialog__body {
    flex: 1;
    min-block-size: 0;
    padding: 16px 24px;
    overflow: auto;
    overscroll-behavior: contain;
    font-size: var(--wk-type-body-md-size);
    line-height: var(--wk-type-body-md-line-height);
    color: var(--wk-color-on-surface-variant);
  }
  .wk-dialog__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
    padding: 8px 24px 24px;
  }
  .wk-dialog__panel--bounce { animation: wk-dialog-nope 300ms var(--wk-ease-emphasized); }
  @keyframes wk-dialog-nope { 40% { transform: scale(1.03); } }

  /* Centred dialog transitions */
  .wk-dialog-enter-active .wk-dialog__panel { transition: transform var(--_enter) var(--wk-spring-fast-spatial), opacity var(--wk-duration-short3) linear; }
  .wk-dialog-enter-active .wk-dialog__scrim { transition: opacity var(--wk-duration-medium1) var(--wk-ease-standard); }
  .wk-dialog-leave-active .wk-dialog__panel { transition: transform var(--_leave) var(--wk-ease-emphasized-accelerate), opacity var(--_leave) var(--wk-ease-emphasized-accelerate); }
  .wk-dialog-leave-active .wk-dialog__scrim { transition: opacity var(--_leave) var(--wk-ease-standard); }
  .wk-dialog-enter-from .wk-dialog__panel { opacity: 0; transform: scale(0.6); }
  .wk-dialog-leave-to .wk-dialog__panel { opacity: 0; transform: scale(0.9); }
  .wk-dialog-enter-from .wk-dialog__scrim,
  .wk-dialog-leave-to .wk-dialog__scrim { opacity: 0; }

  /* Bottom sheet */
  .wk-dialog--sheet { place-items: end stretch; padding: 0; padding-block-start: 48px; }
  .wk-dialog--sheet .wk-dialog__panel {
    inline-size: 100%;
    max-block-size: 100%;
    border-radius: var(--wk-radius-xl) var(--wk-radius-xl) 0 0;
    padding-block-end: env(safe-area-inset-bottom);
    overflow: visible;
    transform: translateY(max(-40px, var(--_drag, 0px)));
    transition: transform var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial);
  }
  /* Covers the gap below the sheet when the spring overshoots upward */
  .wk-dialog--sheet .wk-dialog__panel::after {
    content: '';
    position: absolute;
    inset-inline: 0;
    inset-block-start: 100%;
    block-size: 64px;
    background: inherit;
  }
  .wk-dialog--dragging .wk-dialog__panel { transition: none; }
  .wk-dialog--dragging .wk-dialog__scrim { opacity: clamp(0.2, calc(1 - var(--_drag) / 600px), 1); }
  .wk-dialog__grabber {
    display: grid;
    place-items: center;
    block-size: 24px;
    cursor: grab;
    touch-action: none;
  }
  .wk-dialog__grabber > span {
    inline-size: 32px;
    block-size: 4px;
    border-radius: var(--wk-radius-full);
    background-color: var(--wk-color-on-surface-variant);
    opacity: 0.4;
  }
  .wk-dialog--sheet .wk-dialog__header { padding-block-start: 4px; touch-action: none; }
  .wk-dialog--sheet .wk-dialog__body { overflow: auto; }
  .wk-dialog-sheet-enter-active .wk-dialog__panel { transition: transform var(--_enter) var(--wk-spring-default-spatial); }
  .wk-dialog-sheet-leave-active .wk-dialog__panel { transition: transform var(--_leave) var(--wk-ease-emphasized-accelerate); }
  .wk-dialog-sheet-enter-active .wk-dialog__scrim { transition: opacity var(--wk-duration-medium2) var(--wk-ease-standard); }
  .wk-dialog-sheet-leave-active .wk-dialog__scrim { transition: opacity var(--_leave) var(--wk-ease-standard); }
  .wk-dialog-sheet-enter-from .wk-dialog__panel,
  .wk-dialog-sheet-leave-to .wk-dialog__panel { transform: translateY(100%); }
  .wk-dialog-sheet-enter-from .wk-dialog__scrim,
  .wk-dialog-sheet-leave-to .wk-dialog__scrim { opacity: 0; }

  /* Reduced motion: cross-fade only */
  @media (prefers-reduced-motion: reduce) {
    .wk-dialog-enter-from .wk-dialog__panel, .wk-dialog-leave-to .wk-dialog__panel,
    .wk-dialog-sheet-enter-from .wk-dialog__panel, .wk-dialog-sheet-leave-to .wk-dialog__panel { transform: none; opacity: 0; }
    .wk-dialog-sheet-enter-active .wk-dialog__panel, .wk-dialog-sheet-leave-active .wk-dialog__panel { transition: opacity 150ms linear; }
    .wk-dialog__panel--bounce { animation: none; }
  }
  [data-wk-reduced-motion='true'] .wk-dialog__panel--bounce { animation: none; }
}
</style>
