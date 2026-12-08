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
