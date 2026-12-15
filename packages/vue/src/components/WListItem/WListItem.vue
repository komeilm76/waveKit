<script setup lang="ts">
/**
 * WListItem — M3 list item: 1–3 lines (56 / 72 / 88 px), leading and trailing slots,
 * interactive as a button (`@click`) or a link (`href`), with state layer + ripple.
 *
 * Swipe actions (`startAction` / `endAction`) — the mobile mail pattern:
 *  - Touch / pen drags reveal the action behind the item, 1:1 under the finger; vertical
 *    movement scrolls the page (axis lock after the touch slop, `touch-action: pan-y`).
 *  - Past the commit point (40 % of the width, or a flick) the icon pops and, on Android,
 *    a 10 ms haptic tick confirms it. Releasing commits; dragging back cancels.
 *  - Dismissing actions fly the row out and emit `action`; the parent removes the item and
 *    WList collapses its height so the rest glide up. `dismiss: false` snaps back.
 *  - Sides follow the writing direction: `startAction` is revealed by swiping toward the end
 *    (rightward in LTR, leftward in RTL); its icon sits on the uncovered edge either way.
 *  - Mouse drags swipe too (`swipeWithMouse`, default on); text selection and native link drag
 *    are suppressed once a drag passes the slop. Set `:swipe-with-mouse="false"` to opt out.
 *  - If the parent keeps the item after a dismissing action (e.g. an undo-less error), the row
 *    slides back instead of staying off-screen.
 *  - **Never swipe-only**: the same actions are real buttons, revealed on hover (fine
 *    pointers) and on keyboard focus — and always available to screen readers.
 */
import { createDragSession, getDirection, rubberBand, shouldDismiss, suppressNextClick } from '@wavekit/core'
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRipple } from '../../composables/useRipple.ts'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'
import type { SwipeAction } from './types.ts'
import { densityAttrs, type Density } from '../../utils/density.ts'

defineOptions({ name: 'WListItem' })

const props = withDefaults(
  defineProps<{
    headline?: string
    /** How much vertical bulk the row keeps: `default` (roomiest), `comfortable`, `compact` (densest). Unset inherits the nearest `[data-density]` (a WList with a density cascades to its items). */
    density?: Density
    supporting?: string
    overline?: string
    /** Render as a link. */
    href?: string
    /** Render as a button (also implied by an `onClick` listener). */
    interactive?: boolean
    disabled?: boolean
    /** Highlights the item (current page / selected row). */
    active?: boolean
    /** Clamp supporting text to 2 lines (3-line item) instead of 1. */
    threeLine?: boolean
    startAction?: SwipeAction
    endAction?: SwipeAction
    /** Allow mouse drags to swipe (default `true`; `false` = touch / pen only). */
    swipeWithMouse?: boolean
    /** Commit distance as a fraction of the row width. */
    swipeThreshold?: number
  }>(),
  {
    headline: undefined,
    density: undefined,
    supporting: undefined,
    overline: undefined,
    href: undefined,
    startAction: undefined,
    endAction: undefined,
    swipeWithMouse: true,
    swipeThreshold: 0.4,
  },
)
const emit = defineEmits<{ click: [e: MouseEvent]; action: [action: SwipeAction, via: 'swipe' | 'button'] }>()
const slots = defineSlots<{
  default?: () => unknown
  leading?: () => unknown
  trailing?: () => unknown
  overline?: () => unknown
  supporting?: () => unknown
}>()
const reduced = useReducedMotion()
// An `@click` listener makes the row a button automatically.
const hasClickListener = Boolean(getCurrentInstance()?.vnode.props?.onClick)
const tag = computed(() => (props.href && !props.disabled ? 'a' : props.interactive || hasClickListener ? 'button' : 'div'))
const isInteractive = computed(() => tag.value !== 'div')
const content = ref<HTMLElement | null>(null)
useRipple(content, { disabled: () => !isInteractive.value || props.disabled || dragging.value })

const lines = computed(() => {
  if (props.threeLine || ((props.overline || slots.overline) && (props.supporting || slots.supporting))) return 3
  return props.supporting || slots.supporting || props.overline || slots.overline ? 2 : 1
})

/* ── swipe ── */
const offset = ref(0)
const dragging = ref(false)
const armed = ref(false)
const leaving = ref(false)
const root = ref<HTMLElement | null>(null)
// Reactive: the background's icon side depends on it. Read on mount and at every drag start.
const rtl = ref(false)
let unmounted = false
onMounted(() => (rtl.value = getDirection(root.value) === 'rtl'))
onBeforeUnmount(() => (unmounted = true))
// One pointer at a time; touch slop before anything moves; horizontal must beat vertical by 20 %.
const drag = createDragSession({ axis: 'x', bias: 1.2 })
const hasSwipe = computed(() => Boolean(props.startAction || props.endAction) && !props.disabled)

/** Action revealed by a given physical offset sign (+ = moved right). */
function actionFor(dx: number): SwipeAction | undefined {
  if (dx === 0) return undefined
  const towardEnd = rtl.value ? dx < 0 : dx > 0
  return towardEnd ? props.startAction : props.endAction
}
const revealed = computed(() => actionFor(offset.value))
/** The uncovered strip is at the inline **end** when the row moved toward the start
 * (left in LTR, right in RTL) — the icon must sit there, not under the row. */
const revealedAtEnd = computed(() => (rtl.value ? offset.value > 0 : offset.value < 0))
const width = () => root.value?.offsetWidth || 360

function onPointerDown(e: PointerEvent) {
  if (!hasSwipe.value || leaving.value || e.button > 0) return
  if (e.pointerType === 'mouse' && !props.swipeWithMouse) return
  if (!drag.start(e)) return
  rtl.value = getDirection(root.value) === 'rtl'
}
function onPointerMove(e: PointerEvent) {
  const m = drag.move(e)
  if (m?.phase !== 'dragging') return
  if (m.started) {
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    // a mouse drag would otherwise start selecting the row's text
    if (e.pointerType === 'mouse') getSelection()?.removeAllRanges()
  }
  const dx = m.delta
  dragging.value = true
  // No action on this side → resist instead of revealing an empty background.
  offset.value = actionFor(dx) ? dx : rubberBand(dx)
  const nowArmed = Boolean(actionFor(dx)) && Math.abs(offset.value) > width() * props.swipeThreshold
  if (nowArmed !== armed.value) {
    armed.value = nowArmed
    if (nowArmed) navigator.vibrate?.(10)
  }
}
/** pointercancel / lostpointercapture: the gesture was taken away (scroll takeover, capture lost) —
 * snap back and never commit. lostpointercapture also follows every pointerup, when this is a no-op. */
function onPointerCancel(e: PointerEvent) {
  if (!drag.cancel(e)) return
  dragging.value = false
  armed.value = false
  offset.value = 0
}
function onPointerUp(e: PointerEvent) {
  const release = drag.end(e)
  if (!release) return
  // the release of a swipe is not a click on the row
  suppressNextClick(e.currentTarget)
  dragging.value = false
  const action = actionFor(offset.value)
  const commit = action && shouldDismiss(offset.value, width(), release.velocity, { distanceRatio: props.swipeThreshold })
  armed.value = false
  if (!action || !commit) {
    offset.value = 0
    return
  }
  trigger(action, 'swipe', Math.sign(offset.value))
}

function trigger(action: SwipeAction, via: 'swipe' | 'button', sign = rtl.value ? -1 : 1) {
  if (action.dismiss === false) {
    offset.value = 0
    emit('action', action, via)
    return
  }
  if (via === 'button' || reduced.value) {
    emit('action', action, via)
    return
  }
  leaving.value = true
  offset.value = sign * width() * 1.1
  // Emit once the row is off-screen; the list then collapses the gap.
  setTimeout(async () => {
    if (unmounted) return
    emit('action', action, via)
    await nextTick()
    // The parent kept the item (validation failed, confirm declined…): bring the row back.
    if (!unmounted) {
      leaving.value = false
      offset.value = 0
    }
  }, 180)
}

function onClick(e: MouseEvent) {
  if (props.disabled) {
    e.preventDefault()
    e.stopPropagation()
    return
  }
  if (isInteractive.value) emit('click', e)
}
const quickActions = computed(() => [props.startAction, props.endAction].filter((a): a is SwipeAction => Boolean(a)))
</script>

<template>
  <li
    ref="root"
    v-bind="densityAttrs(density)"
    :class="[
      'wk-list-item',
      `wk-list-item--${lines}-line`,
      {
        'wk-list-item--interactive': isInteractive,
        'wk-list-item--active': active,
        'wk-list-item--disabled': disabled,
        'wk-list-item--swiping': dragging,
        'wk-list-item--leaving': leaving,
        'wk-list-item--armed': armed,
        'wk-list-item--swipeable': hasSwipe,
      },
    ]"
  >
    <div
      v-if="hasSwipe"
      :class="['wk-list-item__swipe-bg', revealed && `wk-list-item__swipe-bg--${revealed.color ?? (revealed === endAction ? 'error' : 'primary')}`, { 'wk-list-item__swipe-bg--end': revealedAtEnd }]"
      aria-hidden="true"
    >
      <span v-if="revealed" class="wk-list-item__swipe-icon">
        <span v-if="revealed.icon" class="wk-list-item__svg" v-html="revealed.icon" />
        <span class="wk-list-item__swipe-label">{{ revealed.label }}</span>
      </span>
    </div>
    <component
      :is="tag"
      ref="content"
      :href="tag === 'a' ? href : undefined"
      :type="tag === 'button' ? 'button' : undefined"
      :disabled="tag === 'button' && disabled ? true : undefined"
      :aria-disabled="tag === 'a' && disabled ? 'true' : undefined"
      :aria-current="active && tag === 'a' ? 'page' : undefined"
      class="wk-list-item__content"
      :style="hasSwipe ? { transform: offset ? `translate3d(${offset}px, 0, 0)` : undefined } : undefined"
      @click="onClick"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
      @lostpointercapture.self="onPointerCancel"
      @dragstart="hasSwipe && $event.preventDefault()"
    >
      <span v-if="$slots.leading" class="wk-list-item__leading"><slot name="leading" /></span>
      <span class="wk-list-item__text">
        <span v-if="overline || $slots.overline" class="wk-list-item__overline"><slot name="overline">{{ overline }}</slot></span>
        <span class="wk-list-item__headline"><slot>{{ headline }}</slot></span>
        <span v-if="supporting || $slots.supporting" class="wk-list-item__supporting"><slot name="supporting">{{ supporting }}</slot></span>
      </span>
      <span v-if="$slots.trailing" class="wk-list-item__trailing"><slot name="trailing" /></span>
    </component>
    <span v-if="quickActions.length && !disabled" class="wk-list-item__quick">
      <button
        v-for="a in quickActions"
        :key="a.value"
        type="button"
        class="wk-list-item__quick-btn"
        :aria-label="a.label"
        :title="a.label"
        @click="trigger(a, 'button')"
      >
        <span v-if="a.icon" class="wk-list-item__svg" aria-hidden="true" v-html="a.icon" />
        <span v-else>{{ a.label }}</span>
      </button>
    </span>
  </li>
</template>
