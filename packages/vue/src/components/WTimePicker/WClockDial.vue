<script setup lang="ts">
/**
 * WClockDial — the touch clock face (hours or minutes). Drag the hand or tap a number; in
 * 24-hour mode the inner ring holds 13–23 and 00. Pointer-only convenience: the accessible,
 * keyboard-complete controls are the hour/minute inputs of WTimePanel, so this is aria-hidden.
 */
import { dialPosition, dialValue, pointToAngle } from '@wavekit/core'
import { computed, ref } from 'vue'

defineOptions({ name: 'WClockDial' })
const props = withDefaults(defineProps<{ mode: 'hour' | 'minute'; value: number; hour12?: boolean; step?: number; size?: number }>(), {
  hour12: true,
  step: 1,
  size: 256,
})
const emit = defineEmits<{ input: [value: number]; commit: [value: number] }>()

const face = ref<HTMLElement | null>(null)
const dragging = ref(false)
const R = computed(() => props.size / 2)
const outerR = computed(() => R.value - 24)
// 24-hour inner ring: far enough in that the selected outer knob (48 px) never touches its labels.
const innerR = computed(() => R.value - 70)
const numbers = computed(() => {
  if (props.mode === 'minute') return Array.from({ length: 12 }, (_, i) => ({ value: i * 5, label: String(i * 5).padStart(2, '0'), inner: false }))
  const outer = Array.from({ length: 12 }, (_, i) => ({ value: i === 0 ? 12 : i, label: String(i === 0 ? 12 : i), inner: false }))
  if (props.hour12) return outer
  const inner = Array.from({ length: 12 }, (_, i) => ({ value: i === 0 ? 0 : i + 12, label: i === 0 ? '00' : String(i + 12), inner: true }))
  return [...outer, ...inner]
})
const pos = (value: number, inner: boolean) => {
  const { angle } = dialPosition(value, props.mode, true)
  const r = inner ? innerR.value : outerR.value
  const rad = (angle * Math.PI) / 180
  return { left: `${R.value + r * Math.sin(rad)}px`, top: `${R.value - r * Math.cos(rad)}px` }
}
const hand = computed(() => {
  const { angle, inner } = dialPosition(props.value, props.mode, props.hour12)
  return { angle, length: inner ? innerR.value : outerR.value }
})
const isSelected = (n: { value: number }) => n.value === props.value

function valueAt(e: PointerEvent): number {
  const rect = face.value!.getBoundingClientRect()
  const x = e.clientX - rect.left
  const y = e.clientY - rect.top
  const angle = pointToAngle(x, y, R.value, R.value)
  const dist = Math.hypot(x - R.value, y - R.value)
  const inner = !props.hour12 && props.mode === 'hour' && dist < (outerR.value + innerR.value) / 2
  return dialValue(angle, props.mode, { inner, hour12: props.hour12, step: props.mode === 'minute' ? props.step : 1 })
}
let dragId: number | null = null
function onDown(e: PointerEvent) {
  // One pointer owns the gesture: a second finger must not yank the hand elsewhere.
  if ((e.pointerType === 'mouse' && e.button !== 0) || dragging.value) return
  dragging.value = true
  dragId = e.pointerId
  face.value?.setPointerCapture?.(e.pointerId)
  emit('input', valueAt(e))
}
function onMove(e: PointerEvent) {
  if (dragging.value && e.pointerId === dragId) emit('input', valueAt(e))
}
function onUp(e: PointerEvent) {
  if (!dragging.value || e.pointerId !== dragId) return
  dragging.value = false
  dragId = null
  emit('commit', valueAt(e))
}
</script>

<template>
  <div
    ref="face"
    :class="['wk-clock-dial', { 'wk-clock-dial--dragging': dragging }]"
    :style="{ inlineSize: `${size}px`, blockSize: `${size}px` }"
    aria-hidden="true"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="(dragging = false), (dragId = null)"
    @lostpointercapture.self="(dragging = false), (dragId = null)"
  >
    <span class="wk-clock-dial__hand" :style="{ blockSize: `${hand.length}px`, rotate: `${hand.angle}deg` }" />
    <span class="wk-clock-dial__center" />
    <span
      v-for="n in numbers"
      :key="`${n.inner}-${n.value}`"
      :class="['wk-clock-dial__number', { 'wk-clock-dial__number--inner': n.inner, 'wk-clock-dial__number--selected': isSelected(n) }]"
      :style="pos(n.value, n.inner)"
    >
      {{ n.label }}
    </span>
  </div>
</template>
