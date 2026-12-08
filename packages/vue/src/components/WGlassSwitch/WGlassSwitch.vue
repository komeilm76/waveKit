<script setup lang="ts">
/**
 * WGlassSwitch — a switch whose thumb is a drop of glass. At rest the thumb is a solid pill;
 * while pressed or dragged it swells and turns into clear glass with a **lip** surface (a
 * raised rim with a concave centre), so the track colour refracts through it: the
 * "liquid" moment that makes the control feel physical.
 *
 * Native `<button role="switch">`: Space/Enter, focus ring, labels and form semantics work.
 * Touch: tap toggles; dragging the thumb past halfway decides the value on release.
 */
import { clamp, getDirection } from '@wavekit/core'
import { computed, ref } from 'vue'
import WGlass from '../WGlass/WGlass.vue'

defineOptions({ name: 'WGlassSwitch' })

const model = defineModel<boolean>({ default: false })
const props = withDefaults(defineProps<{ disabled?: boolean; label?: string }>(), { disabled: false, label: undefined })
const emit = defineEmits<{ change: [value: boolean] }>()
defineSlots<{ default?: () => unknown }>()

const TRAVEL = 24 // px the thumb travels (track 64 − thumb 32 − 2×4 inset)
const btn = ref<HTMLButtonElement | null>(null)
const pressed = ref(false)
const drag = ref<number | null>(null) // 0…1 while dragging
let startX = 0
let moved = false
let suppressClick = false

const rtl = () => getDirection(btn.value) === 'rtl'
const position = computed(() => drag.value ?? (model.value ? 1 : 0))

function set(v: boolean) {
  if (v === model.value) return
  model.value = v
  emit('change', v)
}
function onPointerDown(e: PointerEvent) {
  if (props.disabled || (e.pointerType === 'mouse' && e.button !== 0)) return
  pressed.value = true
  startX = e.clientX
  moved = false
  btn.value?.setPointerCapture?.(e.pointerId)
}
function onPointerMove(e: PointerEvent) {
  if (!pressed.value) return
  const dx = (e.clientX - startX) * (rtl() ? -1 : 1)
  if (!moved && Math.abs(dx) < 4) return
  moved = true
  drag.value = clamp((model.value ? 1 : 0) + dx / TRAVEL, 0, 1)
}
function onPointerUp() {
  if (!pressed.value) return
  pressed.value = false
  if (moved && drag.value !== null) {
    set(drag.value >= 0.5)
    suppressClick = true
  }
  drag.value = null
}
function onClick() {
  if (suppressClick) {
    suppressClick = false
    return
  }
  if (!props.disabled) set(!model.value)
}
</script>

<template>
  <label :class="['wk-glass-switch', { 'wk-glass-switch--on': model, 'wk-glass-switch--pressed': pressed, 'wk-glass-switch--dragging': drag !== null, 'wk-glass-switch--disabled': disabled }]">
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
      @pointercancel="onPointerUp"
      @lostpointercapture="onPointerUp"
    >
      <span class="wk-glass-switch__fill" />
      <WGlass as="span" class="wk-glass-switch__thumb" surface="lip" :radius="999" :bezel="10" :thickness="14" :blur="0" :specular="0.7" tint="none" />
    </button>
    <span v-if="$slots.default" class="wk-glass-switch__label"><slot /></span>
  </label>
</template>

<style>
@layer wavekit.components {
  .wk-glass-switch { display: inline-flex; align-items: center; gap: 12px; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .wk-glass-switch--disabled { cursor: default; opacity: 0.38; }
  .wk-glass-switch__track {
    position: relative;
    inline-size: 64px;
    block-size: 32px;
    padding: 0;
    border: 0;
    border-radius: var(--wk-radius-full);
    background-color: color-mix(in oklch, var(--wk-color-on-surface) 18%, transparent);
    cursor: inherit;
    touch-action: pan-y;
    /* invisible 48 px target */
    outline-offset: 2px;
  }
  .wk-glass-switch__track::before { content: ''; position: absolute; inset: -8px; }
  .wk-glass-switch__track:focus-visible { outline: 3px solid var(--wk-color-primary); }
  .wk-glass-switch__fill {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background-color: var(--wk-color-primary);
    opacity: var(--_pos);
    transition: opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  .wk-glass-switch__thumb.wk-glass {
    position: absolute;
    inset-block-start: 4px;
    inset-inline-start: 4px;
    inline-size: 32px;
    block-size: 24px;
    background-color: #fff;
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.3);
    translate: calc(var(--_pos) * 24px) 0;
    transition:
      translate var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial),
      scale var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial),
      background-color var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  .wk-glass-switch__thumb.wk-glass:dir(rtl) { translate: calc(var(--_pos) * -24px) 0; }
  /* pressed: the thumb swells and becomes clear glass */
  .wk-glass-switch--pressed .wk-glass-switch__thumb.wk-glass {
    scale: 1.45 1.5;
    background-color: rgb(255 255 255 / 0.08);
    box-shadow:
      inset 0 0 0 1px rgb(255 255 255 / 0.5),
      inset 0 1px 2px rgb(255 255 255 / 0.7),
      0 4px 12px rgb(0 0 0 / 0.2);
  }
  .wk-glass-switch--dragging .wk-glass-switch__thumb.wk-glass, .wk-glass-switch--dragging .wk-glass-switch__fill { transition-property: scale, background-color; }
  @media (hover: hover) {
    .wk-glass-switch:not(.wk-glass-switch--disabled):hover .wk-glass-switch__thumb.wk-glass:not(:is(.wk-glass-switch--pressed *)) { scale: 1.06; }
  }
  @media (prefers-reduced-motion: reduce) {
    .wk-glass-switch__thumb.wk-glass { transition-duration: 0s, 0s, 150ms; }
    .wk-glass-switch--pressed .wk-glass-switch__thumb.wk-glass { scale: 1; }
  }
}
</style>
