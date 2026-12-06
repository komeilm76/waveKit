<script setup lang="ts">
/**
 * WSwitch — binary on/off control (`role="switch"`).
 *
 * - Tap/click or Space/Enter to toggle; on touch & mouse you can also *drag* the thumb.
 * - The thumb grows while pressed and settles with a spatial spring; colours use an effects
 *   spring (no overshoot) — the Material 3 Expressive motion recipe.
 * - Optional subtle haptic tick on touch devices that support `navigator.vibrate`.
 * - Participates in native forms through a hidden input when `name` is set.
 */
import { computed, ref, useId } from 'vue'

defineOptions({ name: 'WSwitch' })

const props = withDefaults(
  defineProps<{
    label?: string
    disabled?: boolean
    size?: 'sm' | 'md'
    /** Show check / close icons inside the thumb. */
    icons?: boolean
    labelPosition?: 'start' | 'end'
    name?: string
    haptics?: boolean
    id?: string
  }>(),
  { size: 'md', labelPosition: 'end', haptics: true, label: undefined, name: undefined, id: undefined },
)
const model = defineModel<boolean>({ default: false })
const emit = defineEmits<{ change: [value: boolean] }>()
defineSlots<{ default?: () => unknown }>()

const autoId = useId()
const switchId = computed(() => props.id ?? `wk-switch-${autoId}`)
const track = ref<HTMLElement | null>(null)
const pressed = ref(false)
const dragX = ref<number | null>(null)
let start: { x: number; offset: number; travel: number; pointerType: string } | null = null
let suppressClick = false
let lastPointer = 'mouse'

function setValue(next: boolean, pointerType?: string) {
  if (props.disabled || next === model.value) return
  model.value = next
  emit('change', next)
  if (props.haptics && pointerType === 'touch' && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate?.(8)
  }
}

function travelPx(): number {
  return props.size === 'sm' ? 16 : 20
}

function onPointerDown(e: PointerEvent) {
  if (props.disabled || e.button > 0) return
  pressed.value = true
  const travel = travelPx()
  start = { x: e.clientX, offset: model.value ? travel : 0, travel, pointerType: e.pointerType }
  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  if (!start) return
  const dx = e.clientX - start.x
  if (dragX.value === null && Math.abs(dx) < 3) return
  const dir = getComputedStyle(e.currentTarget as HTMLElement).direction === 'rtl' ? -1 : 1
  dragX.value = Math.min(start.travel, Math.max(0, start.offset + dx * dir))
}

function onPointerUp(e: PointerEvent) {
  if (!start) return
  const s = start
  start = null
  pressed.value = false
  if (dragX.value !== null) {
    const next = dragX.value > s.travel / 2
    dragX.value = null
    suppressClick = true // the click that follows a drag must not toggle again
    setValue(next, s.pointerType)
    // Some browsers don't fire click after a captured drag — release the guard next tick.
    setTimeout(() => (suppressClick = false), 0)
  } else if (s.pointerType === 'touch') {
    // A plain tap: the native click will toggle; remember modality for haptics.
    lastPointer = 'touch'
  }
  ;(e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId)
}

function onPointerCancel() {
  start = null
  pressed.value = false
  dragX.value = null
}

const thumbStyle = computed(() => (dragX.value !== null ? { transform: `translateX(${dragX.value}px)`, transition: 'none' } : undefined))
/** Native click: fired by tap, mouse click, Space/Enter and label clicks. */
function onNativeClick() {
  const p = lastPointer
  lastPointer = 'mouse'
  if (suppressClick) {
    suppressClick = false
    return
  }
  setValue(!model.value, p)
}
</script>

<template>
  <label
    :class="[
      'wk-switch',
      `wk-switch--${size}`,
      { 'wk-switch--on': model, 'wk-switch--disabled': disabled, 'wk-switch--start': labelPosition === 'start' },
    ]"
    :for="switchId"
  >
    <button
      :id="switchId"
      ref="track"
      type="button"
      role="switch"
      class="wk-switch__track"
      :aria-checked="model ? 'true' : 'false'"
      :disabled="disabled"
      :data-pressed="pressed ? '' : undefined"
      :data-dragging="dragX !== null ? '' : undefined"
      @click="onNativeClick"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
    >
      <span class="wk-switch__thumb" :style="thumbStyle">
        <span class="wk-switch__handle">
          <svg v-if="icons" class="wk-switch__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path v-if="model" d="M9.55 18 3.85 12.3l1.43-1.43 4.27 4.28 9.17-9.18 1.43 1.43Z" />
            <path v-else d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" />
          </svg>
        </span>
      </span>
    </button>
    <span v-if="label || $slots.default" class="wk-switch__label"><slot>{{ label }}</slot></span>
    <input v-if="name" type="hidden" :name="name" :value="model ? 'on' : ''" />
  </label>
</template>

<style>
@layer wavekit.components {
  .wk-switch {
    --_w: 52px;
    --_h: 32px;
    --_travel: 20px;
    --_dot-off: 16px;
    --_dot-on: 24px;
    --_dot-pressed: 28px;
    display: inline-flex;
    align-items: center;
    gap: 12px;
    cursor: pointer;
    font-family: var(--wk-font-sans);
    font-size: var(--wk-type-body-lg-size);
    color: var(--wk-color-on-surface);
    -webkit-tap-highlight-color: transparent;
    user-select: none;
    -webkit-user-select: none;
  }
  .wk-switch--start { flex-direction: row-reverse; }
  .wk-switch--sm { --_w: 40px; --_h: 24px; --_travel: 16px; --_dot-off: 12px; --_dot-on: 18px; --_dot-pressed: 20px; font-size: var(--wk-type-body-md-size); }

  .wk-switch__track {
    position: relative;
    flex: none;
    inline-size: var(--_w);
    block-size: var(--_h);
    padding: 0;
    margin: 0;
    border: 2px solid var(--wk-color-outline);
    border-radius: var(--wk-radius-full);
    background-color: var(--wk-color-surface-container-highest);
    cursor: inherit;
    touch-action: pan-y; /* horizontal drags belong to the switch, vertical scroll to the page */
    outline: none;
    transition:
      background-color var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects),
      border-color var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  /* 48 px touch target */
  .wk-switch__track::after {
    content: '';
    position: absolute;
    inset: calc((var(--_h) - var(--wk-target-min)) / 2 - 2px) -2px;
  }
  .wk-switch__track:focus-visible {
    outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color);
    outline-offset: var(--wk-focus-ring-offset);
  }
  .wk-switch__thumb {
    position: absolute;
    inset-block-start: -2px;
    inset-inline-start: -2px;
    display: grid;
    place-items: center;
    inline-size: var(--_h);
    block-size: var(--_h);
    border-radius: 50%;
    transition: transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial);
  }
  [dir='rtl'] .wk-switch__thumb, .wk-switch__thumb:dir(rtl) { --_dir: -1; }
  /* State layer halo around the thumb */
  .wk-switch__thumb::before {
    content: '';
    position: absolute;
    inset: -8px;
    border-radius: 50%;
    background-color: var(--wk-color-on-surface);
    opacity: 0;
    transition: opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  @media (hover: hover) {
    .wk-switch:not(.wk-switch--disabled):hover .wk-switch__thumb::before { opacity: var(--wk-state-hover); }
  }
  .wk-switch__track:focus-visible .wk-switch__thumb::before { opacity: var(--wk-state-focus); }
  .wk-switch__track[data-pressed] .wk-switch__thumb::before { opacity: var(--wk-state-pressed); }

  .wk-switch__handle {
    position: relative;
    display: grid;
    place-items: center;
    inline-size: var(--_dot-off);
    block-size: var(--_dot-off);
    border-radius: 50%;
    background-color: var(--wk-color-outline);
    color: var(--wk-color-surface-container-highest);
    box-shadow: var(--wk-elevation-0);
    transition:
      inline-size var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial),
      block-size var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial),
      background-color var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects),
      color var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  .wk-switch__icon { inline-size: 16px; block-size: 16px; fill: currentColor; }
  .wk-switch--sm .wk-switch__icon { inline-size: 12px; block-size: 12px; }
  .wk-switch__track:has(.wk-switch__icon) .wk-switch__handle { inline-size: var(--_dot-on); block-size: var(--_dot-on); }

  /* On */
  .wk-switch--on .wk-switch__track { background-color: var(--wk-color-primary); border-color: var(--wk-color-primary); }
  .wk-switch--on .wk-switch__thumb { transform: translateX(calc(var(--_travel) * var(--_dir, 1))); }
  .wk-switch--on .wk-switch__handle {
    inline-size: var(--_dot-on);
    block-size: var(--_dot-on);
    background-color: var(--wk-color-on-primary);
    color: var(--wk-color-primary);
  }
  .wk-switch--on .wk-switch__thumb::before { background-color: var(--wk-color-primary); }

  /* Pressed / dragging: thumb grows */
  .wk-switch__track[data-pressed] .wk-switch__handle,
  .wk-switch__track[data-dragging] .wk-switch__handle { inline-size: var(--_dot-pressed); block-size: var(--_dot-pressed); }

  /* Disabled */
  .wk-switch--disabled { cursor: not-allowed; color: color-mix(in oklab, var(--wk-color-on-surface) 38%, transparent); }
  .wk-switch--disabled .wk-switch__track { opacity: 0.38; }

  @media (prefers-reduced-motion: reduce) {
    .wk-switch__thumb, .wk-switch__handle { transition-duration: 0ms; }
  }
  [data-wk-reduced-motion='true'] .wk-switch__thumb,
  [data-wk-reduced-motion='true'] .wk-switch__handle { transition-duration: 0ms; }
}
</style>
