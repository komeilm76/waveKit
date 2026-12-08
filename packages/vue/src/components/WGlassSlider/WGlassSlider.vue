<script setup lang="ts">
/**
 * WGlassSlider — a slider with a glass thumb that swells into a clear lens while dragged, so
 * the fill underneath refracts through it.
 *
 * Interaction is a real `<input type="range">` stretched over the control (transparent): every
 * platform's keyboard (arrows, PageUp/Down, Home/End), touch, screen-reader and form
 * behaviour comes for free, and RTL flips automatically.
 */
import { computed, ref } from 'vue'
import WGlass from '../WGlass/WGlass.vue'

defineOptions({ name: 'WGlassSlider', inheritAttrs: false })

const model = defineModel<number>({ default: 0 })
const props = withDefaults(
  defineProps<{ min?: number; max?: number; step?: number; disabled?: boolean; label?: string; valueText?: (v: number) => string }>(),
  { min: 0, max: 100, step: 1, disabled: false, label: undefined, valueText: undefined },
)
const emit = defineEmits<{ change: [value: number] }>()

const pressed = ref(false)
const ratio = computed(() => (props.max === props.min ? 0 : (model.value - props.min) / (props.max - props.min)))
function onInput(e: Event) {
  model.value = Number((e.target as HTMLInputElement).value)
}
function release() {
  if (!pressed.value) return
  pressed.value = false
  window.removeEventListener('pointerup', release)
  window.removeEventListener('pointercancel', release)
}
function onPointerDown() {
  if (props.disabled) return
  pressed.value = true
  window.addEventListener('pointerup', release)
  window.addEventListener('pointercancel', release)
}
</script>

<template>
  <div
    :class="['wk-glass-slider', { 'wk-glass-slider--pressed': pressed, 'wk-glass-slider--disabled': disabled }]"
    :style="{ '--_ratio': ratio }"
  >
    <div class="wk-glass-slider__track"><div class="wk-glass-slider__fill" /></div>
    <WGlass as="span" class="wk-glass-slider__thumb" surface="convex-squircle" :radius="999" :bezel="12" :thickness="18" :blur="0" :specular="0.8" tint="none" />
    <input
      v-bind="$attrs"
      class="wk-glass-slider__input"
      type="range"
      :min="min"
      :max="max"
      :step="step"
      :value="model"
      :disabled="disabled"
      :aria-label="label"
      :aria-valuetext="valueText?.(model)"
      @input="onInput"
      @change="emit('change', Number(($event.target as HTMLInputElement).value))"
      @pointerdown="onPointerDown"
    />
  </div>
</template>

<style>
@layer wavekit.components {
  .wk-glass-slider {
    --_thumb-w: 36px;
    --_thumb-h: 24px;
    position: relative;
    display: flex;
    align-items: center;
    block-size: 48px;
    min-inline-size: 120px;
    -webkit-tap-highlight-color: transparent;
  }
  .wk-glass-slider--disabled { opacity: 0.38; }
  .wk-glass-slider__track {
    position: absolute;
    inset-inline: 0;
    block-size: 6px;
    border-radius: var(--wk-radius-full);
    background-color: color-mix(in oklch, var(--wk-color-on-surface) 16%, transparent);
    overflow: hidden;
  }
  .wk-glass-slider__fill {
    block-size: 100%;
    inline-size: calc(var(--_ratio) * 100%);
    background-color: var(--wk-color-primary);
  }
  .wk-glass-slider__thumb.wk-glass {
    position: absolute;
    inset-inline-start: calc(var(--_ratio) * (100% - var(--_thumb-w)));
    inline-size: var(--_thumb-w);
    block-size: var(--_thumb-h);
    background-color: #fff;
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.3);
    pointer-events: none;
    transition:
      scale var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial),
      background-color var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  .wk-glass-slider--pressed .wk-glass-slider__thumb.wk-glass {
    scale: 1.5 1.6;
    background-color: rgb(255 255 255 / 0.06);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.55), inset 0 1px 2px rgb(255 255 255 / 0.7), 0 4px 14px rgb(0 0 0 / 0.22);
  }
  .wk-glass-slider__input {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
    touch-action: pan-y;
  }
  .wk-glass-slider__input:disabled { cursor: default; }
  .wk-glass-slider:has(.wk-glass-slider__input:focus-visible) .wk-glass-slider__thumb.wk-glass {
    outline: 3px solid var(--wk-color-primary);
    outline-offset: 3px;
  }
  @media (prefers-reduced-motion: reduce) {
    .wk-glass-slider--pressed .wk-glass-slider__thumb.wk-glass { scale: 1; }
  }
}
</style>
