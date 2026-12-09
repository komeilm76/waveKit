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
import { dragSlop } from '@wavekit/core'
import { computed, ref, useId } from 'vue'
import { joinIds } from '../../utils/ids.ts'

// class/style go on the root; everything else (aria-*, data-*, listeners) on the switch itself,
// so e.g. `aria-label` names the control instead of being ignored on the <label>.
defineOptions({ name: 'WSwitch', inheritAttrs: false })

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
    /** Error state; a string is also shown as the message under the switch (e.g. from `useForm`). */
    error?: string | boolean
  }>(),
  { size: 'md', labelPosition: 'end', haptics: true, label: undefined, name: undefined, id: undefined, error: undefined },
)
const model = defineModel<boolean>({ default: false })
const emit = defineEmits<{ change: [value: boolean] }>()
defineSlots<{ default?: () => unknown }>()

const autoId = useId()
const switchId = computed(() => props.id ?? `wk-switch-${autoId}`)
const errorText = computed(() => (typeof props.error === 'string' ? props.error : ''))
const track = ref<HTMLElement | null>(null)
const pressed = ref(false)
const dragX = ref<number | null>(null)
let start: { x: number; offset: number; travel: number; pointerType: string; id: number; slop: number } | null = null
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
  // One pointer owns the gesture: a second finger neither restarts nor steers it.
  if (props.disabled || e.button > 0 || start) return
  pressed.value = true
  const travel = travelPx()
  start = { x: e.clientX, offset: model.value ? travel : 0, travel, pointerType: e.pointerType, id: e.pointerId, slop: dragSlop(e.pointerType) }
  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  if (!start || e.pointerId !== start.id) return
  const dx = e.clientX - start.x
  // A tap that wobbles (a finger rolls ~5 px) must stay a tap — the pointer-specific slop decides.
  if (dragX.value === null && Math.abs(dx) < start.slop) return
  // The thumb sits under the finger, so it tracks the finger's absolute travel (catching up on the
  // slop) rather than lagging it — "past halfway" means where the finger is.
  const dir = getComputedStyle(e.currentTarget as HTMLElement).direction === 'rtl' ? -1 : 1
  dragX.value = Math.min(start.travel, Math.max(0, start.offset + dx * dir))
}

function onPointerUp(e: PointerEvent) {
  if (!start || e.pointerId !== start.id) return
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

/** Also bound to `lostpointercapture`: capture can vanish without pointerup/cancel, which would
 * otherwise leave `start` set and make the next plain hover drag the thumb. */
function onPointerCancel(e?: PointerEvent) {
  if (start && e && e.pointerId !== start.id) return
  start = null
  pressed.value = false
  dragX.value = null
}

const thumbStyle = computed(() => (dragX.value !== null ? { transform: `translateX(calc(${dragX.value}px * var(--_dir, 1)))`, transition: 'none' } : undefined))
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
      { 'wk-switch--on': model, 'wk-switch--disabled': disabled, 'wk-switch--start': labelPosition === 'start', 'wk-switch--error': !!error },
      $attrs.class,
    ]"
    :style="($attrs.style as any)"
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
      @lostpointercapture.self="onPointerCancel"
      v-bind="{ ...$attrs, class: undefined, style: undefined }"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="joinIds($attrs['aria-describedby'], errorText ? `${switchId}-error` : undefined)"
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
    <span v-if="errorText" :id="`${switchId}-error`" class="wk-support-text wk-support-text--error" aria-hidden="true">{{ errorText }}</span>
  </label>
</template>
