<script lang="ts">
import type { InjectionKey } from 'vue'

/** One button of a WGlassAlert (UIAlertAction). */
export interface GlassAlertAction {
  label: string
  /** `cancel`: leading in a row, last in a stack, and what Esc triggers. `destructive`: red text. */
  role?: 'cancel' | 'destructive'
  /** The default action (`preferredAction`): filled with the primary colour; Enter triggers it. One per alert. */
  preferred?: boolean
  disabled?: boolean
  /** Passed back with the `action` event; defaults to the label. */
  value?: unknown
}

export type GlassAlertCloseReason = 'action' | 'esc'

/** Fields inside an alert sit on its glass: they draw flat (glass inside glass only sees the panel). */
export const GLASS_ALERT_KEY: InjectionKey<{ flat: true }> = Symbol('wk-glass-alert')
</script>

<script setup lang="ts">
/**
 * WGlassAlert — the iOS 26 alert on Liquid Glass: a title, a message and up to a few capsule
 * buttons on a thick glass panel, over a dimmed (not blurred) page.
 *
 * - Geometry (measured on a native `UIAlertController`): a 320 px panel with 40 px corners,
 *   concentric with 48 px capsules inset 16 px, 8 px apart. Title (17 px, semibold) and message
 *   (15 px) sit on the leading side, as iOS 26 sets them.
 * - Buttons: two side by side, three or more stacked; two whose labels do not fit stack too. The
 *   `cancel` action goes first in a row and last in a stack. The `preferred` action is filled and
 *   Enter triggers it; Esc triggers `cancel` (or the only action of a one-button alert).
 * - Press and slide: press a button, slide onto another and let go to choose it, as on iOS.
 * - Motion: shrinks into place from 1.15× as it fades in, and only fades as it goes. Reduced
 *   motion fades only. The opacity is animated on the glass itself, never on an ancestor: an
 *   element with opacity below 1 is a backdrop root, and glass inside one has nothing to refract.
 * - WAI-ARIA `alertdialog`: labelled by the title, described by the message, focus trapped and
 *   returned. Initial focus goes to a field in the content, else the least destructive action.
 *   A tap outside does nothing (an alert asks for a decision). Fields in the default slot
 *   (WGlassField) draw flat on the panel, and Enter in them triggers the preferred action.
 */
import { createFocusTrap, getDirection, lockScroll, type FocusTrap } from '@wavekit/core'
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, provide, ref, useId, useSlots, watch } from 'vue'
import { useClientTeleport } from '../../composables/useClientTeleport.ts'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'
import { useThemeScope } from '../../composables/useThemeScope.ts'
import { isTopModal, pushModal, removeModal } from '../../utils/modal-stack.ts'
import WGlass from '../WGlass/WGlass.vue'

defineOptions({ name: 'WGlassAlert', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    title?: string
    message?: string
    /** The buttons, in reading order (the cancel action is moved to its platform place). */
    actions?: GlassAlertAction[]
    /** Stack the buttons even when two would fit side by side. */
    stacked?: boolean
    /** `light`: the theme's surface tint (follows the colour mode). `dark`: dark glass, white text. */
    tint?: 'light' | 'dark'
    /** Teleport target. `false` renders in place. */
    teleport?: string | false
  }>(),
  { title: undefined, message: undefined, actions: () => [{ label: 'OK' }], tint: 'light', teleport: 'body' },
)
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{
  action: [action: GlassAlertAction, value: unknown]
  close: [reason: GlassAlertCloseReason]
  opened: []
  closed: []
}>()
defineSlots<{
  title?: () => unknown
  message?: () => unknown
  /** Extra content under the message, usually one or two WGlassFields. */
  default?: () => unknown
}>()

const teleportReady = useClientTeleport()
const reduced = useReducedMotion()
const scope = useThemeScope()
const uid = useId()
const titleId = `wk-glass-alert-title-${uid}`
const messageId = `wk-glass-alert-message-${uid}`
const token = Symbol('wk-glass-alert')

/** Display order: a row leads with the cancel action, a stack ends with it. */
const tooWide = ref(false)
const isStacked = computed(() => props.stacked || props.actions.length > 2 || tooWide.value)
const ordered = computed(() => {
  const list = props.actions.map((action, index) => ({ action, index }))
  const cancel = list.filter((a) => a.action.role === 'cancel')
  const rest = list.filter((a) => a.action.role !== 'cancel')
  return isStacked.value ? [...rest, ...cancel] : [...cancel, ...rest]
})
const cancelAction = computed(() => props.actions.find((a) => a.role === 'cancel') ?? (props.actions.length === 1 ? props.actions[0] : undefined))
const preferredAction = computed(() => props.actions.find((a) => a.preferred))

const panel = ref<InstanceType<typeof WGlass> | null>(null)
const actionsEl = ref<HTMLElement | null>(null)
const panelEl = () => (panel.value?.$el as HTMLElement | undefined) ?? null

function choose(action: GlassAlertAction | undefined, reason: GlassAlertCloseReason = 'action') {
  // A second press while it closes does nothing.
  if (!action || action.disabled || !open.value) return
  emit('action', action, action.value === undefined ? action.label : action.value)
  open.value = false
  emit('close', reason)
}
provide(GLASS_ALERT_KEY, { flat: true })

/** Esc → the cancel action. Enter → the preferred one, unless a button or a multi-line field has focus (they own Enter). */
function onKeydown(e: KeyboardEvent) {
  if (e.isComposing || !isTopModal(token)) return
  if (e.key === 'Escape') {
    e.stopPropagation()
    if (cancelAction.value && !cancelAction.value.disabled) choose(cancelAction.value, 'esc')
    return
  }
  if (e.key !== 'Enter' || e.defaultPrevented || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return
  const target = e.target as HTMLElement | null
  if (!panelEl()?.contains(target) || target?.closest('button, a[href], textarea, select, [role="button"], [contenteditable]')) return
  if (!preferredAction.value || preferredAction.value.disabled) return
  e.preventDefault()
  choose(preferredAction.value)
}

/* ── layout: two labels that do not fit side by side stack ── */
async function measure() {
  tooWide.value = false
  if (props.stacked || props.actions.length !== 2) return
  await nextTick()
  const labels = actionsEl.value?.querySelectorAll<HTMLElement>('.wk-glass-alert__label') ?? []
  tooWide.value = Array.from(labels).some((l) => l.scrollWidth > l.clientWidth + 0.5)
}

/* ── press and slide ── */
const pressed = ref(-1)
const sliding = ref(false)
let origin = -1
let swallowUntil = 0
function actionAt(x: number, y: number): number {
  const hit = document.elementFromPoint?.(x, y)?.closest<HTMLElement>('.wk-glass-alert__action')
  if (!hit || !actionsEl.value?.contains(hit) || hit.hasAttribute('disabled')) return -1
  return Number(hit.dataset.index)
}
function onPointerDown(e: PointerEvent, index: number) {
  if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0) || props.actions[index]?.disabled) return
  origin = index
  pressed.value = index
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', endSlide)
}
function onPointerMove(e: PointerEvent) {
  if (origin < 0 || !e.isPrimary) return
  const now = actionAt(e.clientX, e.clientY)
  if (now !== origin) sliding.value = true
  pressed.value = now
}
function onPointerUp(e: PointerEvent) {
  if (!e.isPrimary) return
  const index = actionAt(e.clientX, e.clientY)
  // A press released where it started is left to the button's own click (also for keyboard and AT).
  // After a slide the slide decides, also back on the first button: a touch that moved never clicks.
  if (index >= 0 && (index !== origin || sliding.value)) {
    swallowUntil = performance.now() + 400
    choose(props.actions[index])
  }
  endSlide()
}
function endSlide() {
  origin = -1
  pressed.value = -1
  sliding.value = false
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', endSlide)
}
function onClick(index: number) {
  if (performance.now() < swallowUntil) return
  choose(props.actions[index])
}

/* ── open / close ── */
let trap: FocusTrap | null = null
let unlock: (() => void) | null = null

/** A field first, else the least destructive action: cancel, else a non-destructive one. */
function initialFocus(): HTMLElement | null {
  const root = panelEl()
  if (!root) return null
  const field = root.querySelector<HTMLElement>('.wk-glass-alert__body :is(input, textarea, select):not([disabled])')
  if (field) return field
  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('.wk-glass-alert__action:not([disabled])'))
  const pick = (test: (a: GlassAlertAction) => boolean) => buttons.find((b) => test(props.actions[Number(b.dataset.index)]!))
  return pick((a) => a.role === 'cancel') ?? pick((a) => a.role !== 'destructive') ?? buttons[0] ?? null
}

// Teleported: keep the writing direction of where the alert is declared (see WDialog).
const instance = getCurrentInstance()
const dir = ref<'ltr' | 'rtl'>('ltr')
function readDirection() {
  if (typeof document === 'undefined') return
  const host = (instance?.subTree?.el as Node | null | undefined)?.parentElement
  dir.value = getDirection(host?.isConnected ? host : document.activeElement)
}

function release() {
  removeModal(token)
  document.removeEventListener('keydown', onKeydown)
  trap?.deactivate()
  trap = null
  unlock?.()
  unlock = null
  endSlide()
}

watch(
  () => open.value && teleportReady.value,
  async (isOpen) => {
    if (typeof document === 'undefined') return
    if (!isOpen) return release()
    pushModal(token)
    unlock = lockScroll()
    document.addEventListener('keydown', onKeydown)
    // An immediate watcher's first run is synchronous, in setup: an alert mounted open has no DOM yet
    // to read its direction from.
    readDirection()
    await nextTick()
    if (instance?.isMounted) readDirection()
    void measure()
    const root = panelEl()
    if (root && open.value) {
      trap = createFocusTrap(root, { initialFocus })
      trap.activate()
    }
  },
  { immediate: true, flush: 'post' },
)
watch(
  () => props.actions.map((a) => a.label).join('\u0000'),
  () => open.value && void measure(),
)
onBeforeUnmount(() => typeof document !== 'undefined' && release())

/** ARIA for the panel (bound as an object: WGlass declares no such props). */
const slots = useSlots()
const panelAttrs = computed<Record<string, unknown>>(() => {
  const titled = Boolean(props.title || slots.title)
  const described = Boolean(props.message || slots.message)
  return {
    role: 'alertdialog',
    'aria-modal': 'true',
    'aria-labelledby': titled ? titleId : described ? messageId : undefined,
    'aria-describedby': titled && described ? messageId : undefined,
    tabindex: '-1',
  }
})

const durations = computed(() => (reduced.value ? { enter: 150, leave: 150 } : { enter: 400, leave: 200 }))

defineExpose({
  /** Closes the alert without choosing an action (`close` is emitted with `'action'`). */
  close: () => {
    if (!open.value) return
    open.value = false
    emit('close', 'action')
  },
})
</script>

<template>
  <Teleport v-if="teleportReady" :to="teleport || 'body'" :disabled="teleport === false">
    <Transition name="wk-glass-alert" :duration="durations" @after-enter="emit('opened')" @after-leave="emit('closed')">
      <div
        v-if="open"
        v-bind="scope.attrs"
        :dir="dir"
        :class="['wk-glass-alert', { 'wk-glass-alert--reduced': reduced, 'wk-glass-alert--sliding': sliding }]"
        :style="[scope.style, { '--_enter': `${durations.enter}ms`, '--_leave': `${durations.leave}ms` }]"
      >
        <div class="wk-glass-alert__scrim" aria-hidden="true" />
        <WGlass
          ref="panel"
          v-bind="{ ...$attrs, ...panelAttrs }"
          :class="['wk-glass-alert__panel', { 'wk-glass-alert__panel--stacked': isStacked }]"
          :radius="40"
          :bezel="22"
          :thickness="40"
          :blur="8"
          :specular="0.6"
          :tint="tint"
        >
          <div v-if="title || $slots.title || message || $slots.message" class="wk-glass-alert__text">
            <h2 v-if="title || $slots.title" :id="titleId" class="wk-glass-alert__title"><slot name="title">{{ title }}</slot></h2>
            <p v-if="message || $slots.message" :id="messageId" class="wk-glass-alert__message"><slot name="message">{{ message }}</slot></p>
          </div>
          <div v-if="$slots.default" class="wk-glass-alert__body"><slot /></div>
          <div ref="actionsEl" class="wk-glass-alert__actions">
            <button
              v-for="{ action, index } in ordered"
              :key="index"
              type="button"
              :data-index="index"
              :disabled="action.disabled"
              :class="[
                'wk-glass-alert__action',
                {
                  'wk-glass-alert__action--preferred': action.preferred,
                  'wk-glass-alert__action--destructive': action.role === 'destructive',
                  'wk-glass-alert__action--cancel': action.role === 'cancel',
                  'wk-glass-alert__action--pressed': pressed === index,
                },
              ]"
              @pointerdown="onPointerDown($event, index)"
              @click="onClick(index)"
            >
              <span class="wk-glass-alert__label">{{ action.label }}</span>
            </button>
          </div>
        </WGlass>
      </div>
    </Transition>
  </Teleport>
</template>
