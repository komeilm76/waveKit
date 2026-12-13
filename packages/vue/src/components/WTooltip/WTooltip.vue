<script setup lang="ts">
/**
 * WTooltip — short, non-interactive hint for a control.
 *
 * Works on every input type (most tooltip libraries ignore touch):
 *  - mouse: show after `delay` on hover, hide on leave (hovering the tooltip keeps it open)
 *  - keyboard: show immediately on focus-visible, hide on blur
 *  - touch: long-press (≈500 ms) shows it, auto-hides 1.5 s after release
 *  - Esc dismisses (WCAG 1.4.13 "dismissible, hoverable, persistent")
 * Positions itself with `position: fixed`, flips to the opposite side when it would overflow,
 * clamps to the viewport, and grows out of the trigger side.
 *
 * `variant="rich"`: an M3 rich tooltip — optional `title`, supporting text and an `actions` slot.
 * Without actions it is still a `tooltip`. With actions it holds interactive content, so it becomes a
 * non-modal `dialog` (labelled by the title) that persists until dismissed: Tab from the trigger
 * moves into the actions, Tab past the last action continues after the trigger, Shift+Tab returns
 * to it, Esc closes and restores focus, and a touch long-press keeps it open until you tap elsewhere.
 *
 * **Liquid Glass** (`glass`, or the site-wide setting): the tip is a pane of regular glass (a capsule
 * when it holds one line). A floating layer: it follows the site setting even from inside a glass
 * surface, and fades through its content and glass, never as a whole (no refraction lost).
 */
import { getDirection } from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useSlots, watch } from 'vue'
import { useThemeScope } from '../../composables/useThemeScope.ts'
import { useClientTeleport } from '../../composables/useClientTeleport.ts'
import { provideGlassSurface, useGlass } from '../../composables/useGlass.ts'
import type { GlassPreference } from '../../context.ts'
import WGlass from '../WGlass/WGlass.vue'

defineOptions({ name: 'WTooltip' })

// Teleported content renders client-side only (see useClientTeleport: SSR hydration).
const teleportReady = useClientTeleport()

type Placement = 'top' | 'bottom' | 'left' | 'right'
const props = withDefaults(
  defineProps<{
    text?: string
    placement?: Placement
    delay?: number
    disabled?: boolean
    offset?: number
    variant?: 'plain' | 'rich'
    /** Rich only: heading above the supporting text. */
    title?: string
    /** Liquid Glass tip (`true` adaptive, `'dark'`); `false` opts out of the site-wide setting. */
    glass?: GlassPreference
  }>(),
  { placement: 'top', delay: 400, offset: 8, text: undefined, variant: 'plain', title: undefined, glass: undefined },
)
defineSlots<{ default?: () => unknown; content?: () => unknown; title?: () => unknown; actions?: (p: { close: () => void }) => unknown }>()
const slots = useSlots()
const rich = computed(() => props.variant === 'rich')
/** Rich with actions: interactive, so a persistent non-modal dialog instead of a tooltip. */
const interactive = computed(() => rich.value && !!slots.actions)
const hasTitle = computed(() => rich.value && !!(props.title || slots.title))

const id = `wk-tooltip-${useId()}`
const titleId = `${id}-title`
const supportId = `${id}-text`
const scope = useThemeScope()
// A layer of its own: glass by the site setting even when declared in a glass surface. Its content
// (rich actions) follows the tip's material, as a menu's does, not the trigger's surface.
const glassTint = useGlass(() => props.glass, { layer: true })
provideGlassSurface(() => glassTint.value !== null)
const trigger = ref<HTMLElement | null>(null)
const tip = ref<HTMLElement | null>(null)
/**
 * Shown state. Optional `v-model:open` lets you show a hint programmatically (onboarding, a
 * validation nudge); hover/focus/long-press keep updating it either way.
 */
const open = defineModel<boolean>('open', { default: false })
const actual = ref<Placement>(props.placement)
const pos = ref({ x: 0, y: 0 })
let showTimer: ReturnType<typeof setTimeout> | null = null
let hideTimer: ReturnType<typeof setTimeout> | null = null
let longPress: ReturnType<typeof setTimeout> | null = null

function clearTimers() {
  for (const t of [showTimer, hideTimer, longPress]) if (t) clearTimeout(t)
  showTimer = hideTimer = longPress = null
}
function show(delay = props.delay) {
  if (props.disabled) return
  clearTimers()
  showTimer = setTimeout(() => (open.value = true), delay)
}
function hide(delay = 0) {
  if (showTimer) clearTimeout(showTimer)
  if (hideTimer) clearTimeout(hideTimer)
  hideTimer = setTimeout(() => (open.value = false), delay)
}

function cancelHide() {
  if (hideTimer) clearTimeout(hideTimer)
  hideTimer = null
}
function onPointerEnter(e: PointerEvent) {
  if (e.pointerType === 'mouse' || e.pointerType === 'pen') show()
}
function onPointerLeave(e: PointerEvent) {
  // A longer grace period when the pointer may be travelling to the tooltip's actions.
  if (e.pointerType === 'mouse' || e.pointerType === 'pen') hide(interactive.value ? 300 : 100)
}
function onPointerDown(e: PointerEvent) {
  if (e.pointerType !== 'touch') {
    hide()
    return
  }
  clearTimers()
  longPress = setTimeout(() => (open.value = true), 500)
}
function onPointerUp(e: PointerEvent) {
  if (e.pointerType !== 'touch') return
  if (longPress) clearTimeout(longPress)
  // Interactive rich tooltips persist until a tap elsewhere (see onDocPointerDown).
  if (open.value && !interactive.value) hide(1500)
}
function onDocPointerDown(e: PointerEvent) {
  if (!open.value || !interactive.value) return
  const n = e.target as Node
  if (trigger.value?.contains(n) || tip.value?.contains(n)) return
  hide()
}
const triggerEl = () => trigger.value?.firstElementChild as HTMLElement | null
const focusables = () => [...(tip.value?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"]), input, select, textarea') ?? [])]
function onFocusOut(e: FocusEvent) {
  if (interactive.value && tip.value?.contains(e.relatedTarget as Node)) return
  hide()
}
function onTipFocusOut(e: FocusEvent) {
  const to = e.relatedTarget as Node | null
  if (tip.value?.contains(to) || trigger.value?.contains(to)) return
  hide()
}
/** Tab from the trigger enters the (teleported) actions. */
function onTriggerKeydown(e: KeyboardEvent) {
  if (e.key !== 'Tab' || e.shiftKey || !interactive.value || !open.value) return
  const first = focusables()[0]
  if (!first) return
  e.preventDefault()
  first.focus()
}
/** Tab out of the actions continues in document order from the trigger. */
function onTipKeydown(e: KeyboardEvent) {
  if (e.key !== 'Tab') return
  const list = focusables()
  const t = triggerEl()
  if (!list.length || !t) return
  if (e.shiftKey && document.activeElement === list[0]) {
    e.preventDefault()
    t.focus()
  } else if (!e.shiftKey && document.activeElement === list[list.length - 1]) {
    // Move to the trigger without preventing default: the browser's Tab then continues from there.
    t.focus()
    hide()
  }
}
function onFocusIn(e: FocusEvent) {
  const t = e.target as HTMLElement
  if (!t.matches || t.matches(':focus-visible')) show(0)
}
/**
 * Window, capture phase: the first listener on the event path. An open tooltip takes this Esc, so
 * the dialog / menu / sheet it sits in (listening on `document`) stays open — the next Esc closes it.
 */
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value && !e.isComposing) {
    e.stopPropagation()
    if (tip.value?.contains(document.activeElement)) triggerEl()?.focus()
    hide()
  }
}

function place() {
  const t = trigger.value?.firstElementChild as HTMLElement | null
  const el = tip.value
  if (!t || !el) return
  const r = t.getBoundingClientRect()
  const w = el.offsetWidth
  const h = el.offsetHeight
  const vw = window.innerWidth
  const vh = window.innerHeight
  const o = props.offset
  const fits: Record<Placement, boolean> = {
    top: r.top - h - o >= 4,
    bottom: r.bottom + h + o <= vh - 4,
    left: r.left - w - o >= 4,
    right: r.right + w + o <= vw - 4,
  }
  const opposite: Record<Placement, Placement> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }
  const p = fits[props.placement] || !fits[opposite[props.placement]] ? props.placement : opposite[props.placement]
  actual.value = p
  let x = p === 'left' ? r.left - w - o : p === 'right' ? r.right + o : r.left + r.width / 2 - w / 2
  let y = p === 'top' ? r.top - h - o : p === 'bottom' ? r.bottom + o : r.top + r.height / 2 - h / 2
  x = Math.min(Math.max(4, x), vw - w - 4)
  y = Math.min(Math.max(4, y), vh - h - 4)
  pos.value = { x, y }
}

const dir = ref<'ltr' | 'rtl'>('ltr')
// Immediate + teleportReady: `v-model:open` may start true, before the teleport target exists.
watch(
  () => open.value && teleportReady.value,
  async (v) => {
    if (!v) return
    dir.value = getDirection(trigger.value?.firstElementChild ?? trigger.value)
    await nextTick()
    place()
  },
  { immediate: true, flush: 'post' },
)

const reposition = () => open.value && place()
onMounted(() => {
  const t = trigger.value?.firstElementChild as HTMLElement | null
  // Interactive rich tooltips describe the trigger with their text only (not the action labels).
  const describedBy = interactive.value ? supportId : id
  t?.setAttribute('aria-describedby', [t.getAttribute('aria-describedby'), describedBy].filter(Boolean).join(' '))
  window.addEventListener('scroll', reposition, { passive: true, capture: true })
  window.addEventListener('resize', reposition, { passive: true })
  window.addEventListener('keydown', onKey, true)
  document.addEventListener('pointerdown', onDocPointerDown, true)
})
onBeforeUnmount(() => {
  clearTimers()
  window.removeEventListener('scroll', reposition, { capture: true })
  window.removeEventListener('resize', reposition)
  window.removeEventListener('keydown', onKey, true)
  document.removeEventListener('pointerdown', onDocPointerDown, true)
})

const style = computed(() => ({ left: `${pos.value.x}px`, top: `${pos.value.y}px` }))
</script>

<template>
  <span
    ref="trigger"
    class="wk-tooltip-trigger"
    @pointerenter="onPointerEnter"
    @pointerleave="onPointerLeave"
    @pointerdown="onPointerDown"
    @pointerup="onPointerUp"
    @pointercancel="clearTimers"
    @focusin="onFocusIn"
    @focusout="onFocusOut"
    @keydown="onTriggerKeydown"
    @contextmenu="open && $event.preventDefault()"
  >
    <slot />
  </span>
  <Teleport v-if="teleportReady" to="body">
    <Transition name="wk-tooltip">
      <div
        v-show="open"
        :id="id"
        ref="tip"
        :role="interactive ? 'dialog' : 'tooltip'"
        :aria-labelledby="interactive && hasTitle ? titleId : undefined"
        :aria-describedby="interactive ? supportId : undefined"
        :dir="dir"
        v-bind="scope.attrs"
        :class="[
          'wk-tooltip',
          `wk-tooltip--${actual}`,
          { 'wk-tooltip--rich': rich, 'wk-tooltip--glass': glassTint, 'wk-tooltip--glass-dark': glassTint === 'dark' },
        ]"
        :style="[scope.style, style]"
        @pointerenter="cancelHide"
        @pointerleave="hide(interactive ? 300 : 100)"
        @focusout="onTipFocusOut"
        @keydown="onTipKeydown"
      >
        <WGlass
          v-if="glassTint"
          as="span"
          class="wk-glass-layer wk-glass-layer--regular"
          radius="auto"
          :bezel="rich ? 14 : 8"
          :thickness="rich ? 22 : 14"
          :blur="4"
          :specular="0.5"
          :tint="glassTint"
        />
        <template v-if="rich">
          <div v-if="hasTitle" :id="titleId" class="wk-tooltip__title"><slot name="title">{{ title }}</slot></div>
          <div :id="supportId" class="wk-tooltip__supporting"><slot name="content">{{ text }}</slot></div>
          <div v-if="$slots.actions" class="wk-tooltip__actions"><slot name="actions" :close="() => hide()" /></div>
        </template>
        <!-- On glass the text is an element, so it can fade on its own (the tip never fades as a whole). -->
        <span v-else-if="glassTint" class="wk-tooltip__label"><slot name="content">{{ text }}</slot></span>
        <slot v-else name="content">{{ text }}</slot>
      </div>
    </Transition>
  </Teleport>
</template>
