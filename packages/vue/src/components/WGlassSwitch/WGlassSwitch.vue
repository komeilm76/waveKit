<script setup lang="ts">
/**
 * WGlassSwitch — a switch whose thumb is a drop of glass. At rest the thumb is a solid pill;
 * while pressed or dragged it swells into a clear convex bubble, so the track colour refracts
 * through it: the "liquid" moment that makes the control feel physical. The thumb is laid out at
 * its swollen size and scaled down at rest, so the glass is drawn 1:1 when it shows.
 *
 * Native `<button role="switch">`: Space/Enter, focus ring, labels and form semantics work.
 * Touch: tap toggles; dragging the thumb past halfway decides the value on release.
 *
 * @deprecated Use `<WSwitch glass>`. Removed in the next major release.
 */
import { clamp, dragSlop, getDirection } from '@wavekit/core'
import { computed, ref, useId } from 'vue'
import { useExposedFocus } from '../../utils/focus.ts'
import { joinIds } from '../../utils/ids.ts'
import WGlass from '../WGlass/WGlass.vue'
import { warnDeprecated } from '../../utils/deprecate.ts'

// Attributes (aria-*, data-*, listeners) belong to the switch button; class/style to the wrapper.
defineOptions({ name: 'WGlassSwitch', inheritAttrs: false })
warnDeprecated('WGlassSwitch', '<WSwitch glass>')

const model = defineModel<boolean>({ default: false })
const props = withDefaults(
  defineProps<{
    disabled?: boolean
    /** Accessible name of the switch (the default slot is the visible label). */
    label?: string
    /** Form field name: submits "on" while checked (like WSwitch). */
    name?: string
    /** Error state; a string is also shown as the message under the switch (e.g. from `useForm`). */
    error?: string | boolean
  }>(),
  { disabled: false, label: undefined, name: undefined, error: undefined },
)
const errorId = `wk-glass-switch-error-${useId()}`
const emit = defineEmits<{ change: [value: boolean] }>()
defineSlots<{ default?: () => unknown }>()

const TRAVEL = 24 // px the thumb travels (track 64 − thumb 32 − 2×4 inset)
const btn = ref<HTMLButtonElement | null>(null)
const pressed = ref(false)
const drag = ref<number | null>(null) // 0…1 while dragging
let startX = 0
let moved = false
let dragId: number | null = null
let slop = 8
let suppressClick = false

const rtl = () => getDirection(btn.value) === 'rtl'
const position = computed(() => drag.value ?? (model.value ? 1 : 0))

function set(v: boolean) {
  if (v === model.value) return
  model.value = v
  emit('change', v)
}
function onPointerDown(e: PointerEvent) {
  // One pointer owns the gesture: a second finger neither restarts nor steers it.
  if (props.disabled || (e.pointerType === 'mouse' && e.button !== 0) || dragId !== null) return
  pressed.value = true
  dragId = e.pointerId
  slop = dragSlop(e.pointerType)
  startX = e.clientX
  moved = false
  btn.value?.setPointerCapture?.(e.pointerId)
}
function onPointerMove(e: PointerEvent) {
  if (!pressed.value || e.pointerId !== dragId) return
  // A tap that wobbles (a finger rolls ~5 px) must stay a tap — the pointer-specific slop decides.
  if (!moved && Math.abs(e.clientX - startX) < slop) return
  // The thumb sits under the finger: it tracks the finger's absolute travel (no lag by the slop).
  moved = true
  const dx = (e.clientX - startX) * (rtl() ? -1 : 1)
  drag.value = clamp((model.value ? 1 : 0) + dx / TRAVEL, 0, 1)
}
function onPointerUp(e: PointerEvent) {
  if (!pressed.value || e.pointerId !== dragId) return
  pressed.value = false
  dragId = null
  if (moved && drag.value !== null) {
    set(drag.value >= 0.5)
    suppressClick = true // the click that follows a drag must not toggle again
    // Some browsers don't fire click after a captured drag — release the guard next tick, or the
    // user's next real click would be swallowed.
    setTimeout(() => (suppressClick = false), 0)
  }
  drag.value = null
}
/** pointercancel / lostpointercapture: the gesture was taken away (scroll takeover, capture lost) —
 * snap back and never commit. lostpointercapture also follows every pointerup, when this is a no-op. */
function onPointerCancel(e?: PointerEvent) {
  if (dragId !== null && e && e.pointerId !== dragId) return
  dragId = null
  pressed.value = false
  drag.value = null
}
function onClick() {
  if (suppressClick) {
    suppressClick = false
    return
  }
  if (!props.disabled) set(!model.value)
}
defineExpose({ focus: useExposedFocus() })
</script>

<template>
  <label
    :class="['wk-glass-switch', { 'wk-glass-switch--on': model, 'wk-glass-switch--pressed': pressed, 'wk-glass-switch--dragging': drag !== null, 'wk-glass-switch--disabled': disabled, 'wk-glass-switch--error': !!error }, $attrs.class]"
    :style="($attrs.style as any)"
  >
    <button
      ref="btn"
      type="button"
      role="switch"
      class="wk-glass-switch__track"
      :aria-checked="model"
      :aria-label="label"
      :disabled="disabled"
      :style="{ '--_pos': position }"
      @click="onClick"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
      @lostpointercapture.self="onPointerCancel"
      v-bind="{ ...$attrs, class: undefined, style: undefined }"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="joinIds($attrs['aria-describedby'], typeof error === 'string' && error ? errorId : undefined)"
    >
      <span class="wk-glass-switch__fill" />
      <!-- A convex bubble when pressed (the lip profile, once it could no longer fold, bent outward all
           round and read as a hollow ring); a slight red/blue split at its rim. -->
      <WGlass
        as="span"
        class="wk-glass-switch__thumb"
        edge="magnify"
        surface="convex-circle"
        :radius="999"
        :bezel="14"
        :thickness="12"
        :min-scale="0.5"
        :blur="0"
        :specular="0.7"
        :dispersion="0.3"
        tint="none"
      />
    </button>
    <span v-if="$slots.default" class="wk-glass-switch__label"><slot /></span>
    <input v-if="name" type="hidden" :name="name" :value="model ? 'on' : ''" />
    <span v-if="typeof error === 'string' && error" :id="errorId" class="wk-support-text wk-support-text--error" aria-hidden="true">{{ error }}</span>
  </label>
</template>
