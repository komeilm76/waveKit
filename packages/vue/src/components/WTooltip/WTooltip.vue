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
 */
import { getDirection } from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useThemeScope } from '../../composables/useThemeScope.ts'

defineOptions({ name: 'WTooltip' })

type Placement = 'top' | 'bottom' | 'left' | 'right'
const props = withDefaults(
  defineProps<{ text?: string; placement?: Placement; delay?: number; disabled?: boolean; offset?: number }>(),
  { placement: 'top', delay: 400, offset: 8, text: undefined },
)
defineSlots<{ default?: () => unknown; content?: () => unknown }>()

const id = `wk-tooltip-${useId()}`
const scope = useThemeScope()
const trigger = ref<HTMLElement | null>(null)
const tip = ref<HTMLElement | null>(null)
const open = ref(false)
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
  if (e.pointerType === 'mouse' || e.pointerType === 'pen') hide(100)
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
  if (open.value) hide(1500)
}
function onFocusIn(e: FocusEvent) {
  const t = e.target as HTMLElement
  if (!t.matches || t.matches(':focus-visible')) show(0)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) {
    e.stopPropagation()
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
watch(open, (v) => {
  if (v) dir.value = getDirection(trigger.value?.firstElementChild ?? trigger.value)
})

watch(open, async (v) => {
  if (!v) return
  await nextTick()
  place()
})

const reposition = () => open.value && place()
onMounted(() => {
  const t = trigger.value?.firstElementChild as HTMLElement | null
  t?.setAttribute('aria-describedby', [t.getAttribute('aria-describedby'), id].filter(Boolean).join(' '))
  window.addEventListener('scroll', reposition, { passive: true, capture: true })
  window.addEventListener('resize', reposition, { passive: true })
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  clearTimers()
  window.removeEventListener('scroll', reposition, { capture: true })
  window.removeEventListener('resize', reposition)
  document.removeEventListener('keydown', onKey)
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
    @focusout="hide()"
    @contextmenu="open && $event.preventDefault()"
  >
    <slot />
  </span>
  <Teleport to="body">
    <Transition name="wk-tooltip">
      <div
        v-show="open"
        :id="id"
        ref="tip"
        role="tooltip"
        :dir="dir"
        v-bind="scope.attrs"
        :class="['wk-tooltip', `wk-tooltip--${actual}`]"
        :style="[scope.style, style]"
        @pointerenter="cancelHide"
        @pointerleave="hide(100)"
      >
        <slot name="content">{{ text }}</slot>
      </div>
    </Transition>
  </Teleport>
</template>

<style>
@layer wavekit.components {
  .wk-tooltip-trigger { display: inline-flex; -webkit-touch-callout: none; }
  .wk-tooltip {
    position: fixed;
    z-index: var(--wk-z-tooltip);
    max-inline-size: min(320px, calc(100vw - 16px));
    padding: 6px 10px;
    border-radius: var(--wk-radius-xs);
    background-color: var(--wk-color-inverse-surface);
    color: var(--wk-color-inverse-on-surface);
    font-family: var(--wk-font-sans);
    font-size: var(--wk-type-body-sm-size);
    line-height: var(--wk-type-body-sm-line-height);
    box-shadow: var(--wk-elevation-2);
    pointer-events: auto;
  }
  .wk-tooltip--top { transform-origin: center bottom; }
  .wk-tooltip--bottom { transform-origin: center top; }
  .wk-tooltip--left { transform-origin: right center; }
  .wk-tooltip--right { transform-origin: left center; }
  .wk-tooltip-enter-active { transition: opacity var(--wk-duration-short3) linear, transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial); }
  .wk-tooltip-leave-active { transition: opacity var(--wk-duration-short2) linear, transform var(--wk-duration-short2) var(--wk-ease-emphasized-accelerate); }
  .wk-tooltip-enter-from, .wk-tooltip-leave-to { opacity: 0; transform: scale(0.8); }
  @media (prefers-reduced-motion: reduce) { .wk-tooltip-enter-from, .wk-tooltip-leave-to { transform: none; } }
}
</style>
