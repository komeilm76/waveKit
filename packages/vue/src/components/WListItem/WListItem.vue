<script setup lang="ts">
/**
 * WListItem — M3 list item: 1–3 lines (56 / 72 / 88 px), leading and trailing slots,
 * interactive as a button (`@click`) or a link (`href`), with state layer + ripple.
 *
 * Swipe actions (`startAction` / `endAction`) — the mobile mail pattern:
 *  - Touch / pen drags reveal the action behind the item, 1:1 under the finger; vertical
 *    movement scrolls the page (axis lock after 4 px, `touch-action: pan-y`).
 *  - Past the commit point (40 % of the width, or a flick) the icon pops and, on Android,
 *    a 10 ms haptic tick confirms it. Releasing commits; dragging back cancels.
 *  - Dismissing actions fly the row out and emit `action`; the parent removes the item and
 *    WList collapses its height so the rest glide up. `dismiss: false` snaps back.
 *  - Sides follow the writing direction: `startAction` is revealed by swiping toward the end.
 *  - **Never swipe-only**: the same actions are real buttons, revealed on hover (fine
 *    pointers) and on keyboard focus — and always available to screen readers.
 */
import { DRAG_START_THRESHOLD, createVelocityTracker, getDirection, rubberBand, shouldDismiss } from '@wavekit/core'
import { computed, getCurrentInstance, ref } from 'vue'
import { useRipple } from '../../composables/useRipple.ts'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'
import type { SwipeAction } from './types.ts'

defineOptions({ name: 'WListItem' })

const props = withDefaults(
  defineProps<{
    headline?: string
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
    /** Allow mouse drags to swipe too (default touch / pen only — mice select text). */
    swipeWithMouse?: boolean
    /** Commit distance as a fraction of the row width. */
    swipeThreshold?: number
  }>(),
  {
    headline: undefined,
    supporting: undefined,
    overline: undefined,
    href: undefined,
    startAction: undefined,
    endAction: undefined,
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
let rtl = false
let drag: { x: number; y: number; id: number; axis: 'x' | 'y' | null } | null = null
let suppressClick = false
const velocity = createVelocityTracker()
const hasSwipe = computed(() => Boolean(props.startAction || props.endAction) && !props.disabled)

/** Action revealed by a given physical offset sign (+ = moved right). */
function actionFor(dx: number): SwipeAction | undefined {
  if (dx === 0) return undefined
  const towardEnd = rtl ? dx < 0 : dx > 0
  return towardEnd ? props.startAction : props.endAction
}
const revealed = computed(() => actionFor(offset.value))
const width = () => root.value?.offsetWidth || 360

function onPointerDown(e: PointerEvent) {
  if (!hasSwipe.value || leaving.value || e.button > 0) return
  if (e.pointerType === 'mouse' && !props.swipeWithMouse) return
  rtl = getDirection(root.value) === 'rtl'
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId, axis: null }
  velocity.reset()
  velocity.add(e.clientX, e.timeStamp)
}
function onPointerMove(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  const dx = e.clientX - drag.x
  const dy = e.clientY - drag.y
  velocity.add(e.clientX, e.timeStamp)
  if (!drag.axis) {
    if (Math.hypot(dx, dy) < DRAG_START_THRESHOLD) return
    drag.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y'
    if (drag.axis === 'y') return
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  }
  if (drag.axis !== 'x') return
  dragging.value = true
  // No action on this side → resist instead of revealing an empty background.
  offset.value = actionFor(dx) ? dx : rubberBand(dx)
  const nowArmed = Boolean(actionFor(dx)) && Math.abs(offset.value) > width() * props.swipeThreshold
  if (nowArmed !== armed.value) {
    armed.value = nowArmed
    if (nowArmed) navigator.vibrate?.(10)
  }
}
function onPointerUp() {
  if (!drag) return
  const wasX = drag.axis === 'x'
  drag = null
  if (!wasX) return
  suppressClick = true
  setTimeout(() => (suppressClick = false), 0)
  dragging.value = false
  const action = actionFor(offset.value)
  const commit = action && shouldDismiss(offset.value, width(), velocity.velocity(), { distanceRatio: props.swipeThreshold })
  armed.value = false
  if (!action || !commit) {
    offset.value = 0
    return
  }
  trigger(action, 'swipe', Math.sign(offset.value))
}

function trigger(action: SwipeAction, via: 'swipe' | 'button', sign = rtl ? -1 : 1) {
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
  setTimeout(() => emit('action', action, via), 180)
}

function onClick(e: MouseEvent) {
  if (suppressClick || props.disabled) {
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
      :class="['wk-list-item__swipe-bg', revealed && `wk-list-item__swipe-bg--${revealed.color ?? (revealed === endAction ? 'error' : 'primary')}`, { 'wk-list-item__swipe-bg--end': offset < 0 }]"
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
      @pointercancel="onPointerUp"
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

<style>
@layer wavekit.components {
  .wk-list-item {
    position: relative;
    display: flex;
    list-style: none;
    overflow: hidden;
    color: var(--wk-color-on-surface);
    font-family: var(--wk-font-sans);
    background-color: var(--wk-color-surface);
  }
  .wk-list-item__content {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 16px;
    flex: 1;
    min-inline-size: 0;
    box-sizing: border-box;
    min-block-size: 56px;
    margin: 0;
    padding: 8px 24px 8px 16px;
    border: 0;
    background-color: inherit;
    color: inherit;
    font: inherit;
    text-align: start;
    text-decoration: none;
    overflow: hidden;
    isolation: isolate;
    outline: none;
    transition: transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial);
    -webkit-tap-highlight-color: transparent;
  }
  .wk-list-item--2-line .wk-list-item__content { min-block-size: 72px; }
  .wk-list-item--3-line .wk-list-item__content { min-block-size: 88px; align-items: flex-start; padding-block: 12px; }
  .wk-list-item--swipeable .wk-list-item__content { touch-action: pan-y; }
  .wk-list-item--swiping .wk-list-item__content { transition: none; user-select: none; }
  .wk-list-item--leaving .wk-list-item__content { transition: transform 180ms var(--wk-ease-emphasized-accelerate); }
  /* state layer */
  .wk-list-item--interactive .wk-list-item__content { cursor: pointer; }
  .wk-list-item--interactive .wk-list-item__content::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    background-color: currentColor;
    opacity: 0;
    transition: opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
    pointer-events: none;
  }
  @media (hover: hover) { .wk-list-item--interactive:not(.wk-list-item--disabled) .wk-list-item__content:hover::after { opacity: var(--wk-state-hover); } }
  .wk-list-item--interactive .wk-list-item__content:active::after { opacity: var(--wk-state-pressed); }
  .wk-list-item__content:focus-visible { outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color); outline-offset: calc(-1 * var(--wk-focus-ring-width)); }
  .wk-list-item--active .wk-list-item__content { background-color: var(--wk-color-secondary-container); color: var(--wk-color-on-secondary-container); }
  .wk-list-item--disabled .wk-list-item__content { opacity: 0.38; cursor: not-allowed; }

  .wk-list-item__leading, .wk-list-item__trailing { display: inline-flex; align-items: center; flex: none; color: var(--wk-color-on-surface-variant); }
  .wk-list-item__leading :where(svg) { inline-size: 24px; block-size: 24px; fill: currentColor; }
  .wk-list-item__trailing { font-size: var(--wk-type-label-sm-size); }
  .wk-list-item__text { display: flex; flex-direction: column; flex: 1; min-inline-size: 0; }
  .wk-list-item__headline {
    overflow: hidden;
    font-size: var(--wk-type-body-lg-size);
    line-height: var(--wk-type-body-lg-line-height);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .wk-list-item__overline { font-size: var(--wk-type-label-sm-size); color: var(--wk-color-on-surface-variant); letter-spacing: 0.04em; }
  .wk-list-item__supporting {
    display: -webkit-box;
    overflow: hidden;
    color: var(--wk-color-on-surface-variant);
    font-size: var(--wk-type-body-md-size);
    line-height: var(--wk-type-body-md-line-height);
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 1;
    line-clamp: 1;
  }
  .wk-list-item--3-line .wk-list-item__supporting { -webkit-line-clamp: 2; line-clamp: 2; }
  .wk-list-item--active .wk-list-item__supporting,
  .wk-list-item--active .wk-list-item__leading,
  .wk-list-item--active .wk-list-item__trailing { color: inherit; }

  /* swipe background */
  .wk-list-item__swipe-bg {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: flex-start;
    padding-inline: 24px;
    background-color: var(--wk-color-surface-container-highest);
    color: var(--wk-color-on-surface-variant);
    transition: background-color var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  .wk-list-item__swipe-bg--end { justify-content: flex-end; }
  .wk-list-item__swipe-icon {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    font-size: var(--wk-type-label-sm-size);
    font-weight: 500;
    transform: scale(0.85);
    transition: transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial);
  }
  .wk-list-item--armed .wk-list-item__swipe-icon { transform: scale(1.12); }
  .wk-list-item--armed .wk-list-item__swipe-bg--primary { background-color: var(--wk-color-primary); color: var(--wk-color-on-primary); }
  .wk-list-item--armed .wk-list-item__swipe-bg--secondary { background-color: var(--wk-color-secondary); color: var(--wk-color-on-secondary); }
  .wk-list-item--armed .wk-list-item__swipe-bg--tertiary { background-color: var(--wk-color-tertiary); color: var(--wk-color-on-tertiary); }
  .wk-list-item--armed .wk-list-item__swipe-bg--error { background-color: var(--wk-color-error); color: var(--wk-color-on-error); }
  .wk-list-item__svg { display: inline-flex; inline-size: 24px; block-size: 24px; }
  .wk-list-item__svg > svg { inline-size: 100%; block-size: 100%; fill: currentColor; }

  /* quick-action buttons: keyboard focus or hover with a fine pointer; always in the a11y tree */
  .wk-list-item__quick {
    position: absolute;
    z-index: 2;
    inset-block: 0;
    inset-inline-end: 8px;
    display: flex;
    align-items: center;
    gap: 4px;
    opacity: 0;
    clip-path: inset(50%);
    transition: opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  .wk-list-item:focus-within .wk-list-item__quick { opacity: 1; clip-path: none; }
  @media (hover: hover) and (pointer: fine) { .wk-list-item:hover .wk-list-item__quick { opacity: 1; clip-path: none; } }
  .wk-list-item--swiping .wk-list-item__quick, .wk-list-item--leaving .wk-list-item__quick { opacity: 0; clip-path: inset(50%); }
  .wk-list-item__quick-btn {
    display: inline-grid;
    place-items: center;
    inline-size: 40px;
    block-size: 40px;
    padding: 0;
    border: 0;
    border-radius: var(--wk-radius-full);
    background-color: var(--wk-color-surface-container-high);
    color: var(--wk-color-on-surface-variant);
    cursor: pointer;
  }
  @media (hover: hover) { .wk-list-item__quick-btn:hover { background-color: var(--wk-color-surface-container-highest); color: var(--wk-color-on-surface); } }
  .wk-list-item__quick-btn:focus-visible { outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color); }
  @media (prefers-reduced-motion: reduce) { .wk-list-item__content { transition: none; } }
}
</style>
