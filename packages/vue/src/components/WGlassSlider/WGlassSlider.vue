<script setup lang="ts">
/**
 * WGlassSlider — a slider with a glass thumb that swells into a clear lens while dragged, so
 * the fill underneath refracts through it. The thumb is laid out at its swollen size and scaled
 * down at rest, so the glass is drawn 1:1 when it shows.
 *
 * Interaction is a real `<input type="range">` stretched over the control (transparent): every
 * platform's keyboard (arrows, PageUp/Down, Home/End), touch, screen-reader and form
 * behaviour comes for free, and RTL flips automatically.
 *
 * @deprecated Use `<WSlider glass>`. Removed in the next major release.
 */
import { clamp } from '@wavekit/core'
import { computed, onBeforeUnmount, ref, useId } from 'vue'
import { useExposedFocus } from '../../utils/focus.ts'
import { joinIds } from '../../utils/ids.ts'
import WGlass from '../WGlass/WGlass.vue'
import { warnDeprecated } from '../../utils/deprecate.ts'

// Attributes (aria-*, data-*, name, listeners) go to the range input; class/style to the wrapper.
defineOptions({ name: 'WGlassSlider', inheritAttrs: false })
warnDeprecated('WGlassSlider', '<WSlider glass>')

const model = defineModel<number>({ default: 0 })
const props = withDefaults(
  defineProps<{
    min?: number
    max?: number
    step?: number
    disabled?: boolean
    label?: string
    valueText?: (v: number) => string
    /** Error state; a string is also shown as the message under the slider (e.g. from `useForm`). */
    error?: string | boolean
  }>(),
  { min: 0, max: 100, step: 1, disabled: false, label: undefined, valueText: undefined, error: undefined },
)
const emit = defineEmits<{ change: [value: number] }>()

const pressed = ref(false)
const errorId = `wk-glass-slider-error-${useId()}`
// Clamped: a model outside min…max (the native input clamps its own value) must not push the thumb off the track.
const ratio = computed(() => (props.max === props.min ? 0 : clamp((model.value - props.min) / (props.max - props.min), 0, 1)))
function onInput(e: Event) {
  model.value = Number((e.target as HTMLInputElement).value)
}
function release() {
  if (!pressed.value) return
  pressed.value = false
  window.removeEventListener('pointerup', release)
  window.removeEventListener('pointercancel', release)
}
onBeforeUnmount(release)
function onPointerDown() {
  if (props.disabled) return
  pressed.value = true
  window.addEventListener('pointerup', release)
  window.addEventListener('pointercancel', release)
}
defineExpose({ focus: useExposedFocus() })
</script>

<template>
  <div
    :class="['wk-glass-slider', { 'wk-glass-slider--pressed': pressed, 'wk-glass-slider--disabled': disabled, 'wk-glass-slider--error': !!error }, $attrs.class]"
    :style="[{ '--_ratio': ratio }, $attrs.style as any]"
  >
    <div class="wk-glass-slider__track"><div class="wk-glass-slider__fill" /></div>
    <WGlass
      as="span"
      class="wk-glass-slider__thumb"
      edge="magnify"
      surface="convex-circle"
      :radius="999"
      :bezel="16"
      :thickness="14"
      :min-scale="0.5"
      :blur="0"
      :specular="0.7"
      :dispersion="0.3"
      tint="none"
    />
    <input
      v-bind="{ ...$attrs, class: undefined, style: undefined }"
      class="wk-glass-slider__input"
      type="range"
      :min="min"
      :max="max"
      :step="step"
      :value="model"
      :disabled="disabled"
      :aria-label="label ?? ($attrs['aria-label'] as string | undefined)"
      :aria-valuetext="valueText?.(model) ?? ($attrs['aria-valuetext'] as string | undefined)"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="joinIds($attrs['aria-describedby'], typeof error === 'string' && error ? errorId : undefined)"
      @input="onInput"
      @change="emit('change', Number(($event.target as HTMLInputElement).value))"
      @pointerdown="onPointerDown"
    />
    <p v-if="typeof error === 'string' && error" :id="errorId" class="wk-support-text wk-support-text--error">{{ error }}</p>
  </div>
</template>
