<script setup lang="ts">
/**
 * WCheckbox — uses a real (visually hidden) `<input type="checkbox">`, so forms, labels,
 * screen readers, autofill and browser validation all work natively. The visual box draws
 * its check mark with an animated SVG stroke and pops with a spatial spring.
 *
 * v-model accepts a boolean, or an array when `value` is set (checkbox groups).
 *
 * `indeterminate` (also `v-model:indeterminate`) shows the mixed dash and is announced as
 * "mixed". Using the checkbox ends it: `update:indeterminate` emits `false` with the change. A
 * parent that handles `update:indeterminate` and keeps it `true` keeps the dash (and the native
 * flag the click cleared); a plain `:indeterminate` follows its next change (e.g. a select-all).
 *
 * `glass` (or the site-wide setting; liquid-glass.md §19): the box is a glass bead — clear glass
 * with a lit rim, filled with tinted glass when checked. While pressed it swells into a clear convex
 * lens (`.wk-checkbox__bubble`, a WGlass laid out at its swollen size), as the glass switch's knob
 * does, and springs back on release. The state layer and the ripple give way to the glass.
 */
import { computed, nextTick, ref, useId, watchEffect } from 'vue'
import { useGlass } from '../../composables/useGlass.ts'
import { useRipple } from '../../composables/useRipple.ts'
import type { GlassPreference } from '../../context.ts'
import { useGlassTouch } from '../../utils/glassTouch.ts'
import { joinIds } from '../../utils/ids.ts'
import WGlass from '../WGlass/WGlass.vue'

defineOptions({ name: 'WCheckbox', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    value?: string | number
    disabled?: boolean
    /** Error state; a string is also shown as the message under the label (e.g. from `useForm`). */
    error?: string | boolean
    name?: string
    required?: boolean
    id?: string
    /** Liquid Glass (`true` adaptive, `'dark'` white text over photos); `false` opts out of the site-wide setting. */
    glass?: GlassPreference
  }>(),
  { label: undefined, value: undefined, name: undefined, id: undefined, glass: undefined },
)
const model = defineModel<boolean | Array<string | number>>({ default: false })
/** Mixed state (the dash); cleared by the user's next change. */
const indeterminate = defineModel<boolean>('indeterminate', { default: false })
const emit = defineEmits<{ change: [value: boolean | Array<string | number>] }>()
defineSlots<{ default?: () => unknown }>()

const autoId = useId()
const inputId = computed(() => props.id ?? `wk-checkbox-${autoId}`)
const errorText = computed(() => (typeof props.error === 'string' ? props.error : ''))
const input = ref<HTMLInputElement | null>(null)
const halo = ref<HTMLElement | null>(null)
const glassTint = useGlass(() => props.glass)
// The press that shows the lens: tracked, as iOS applies `:active` to a label unreliably.
const glassTouch = useGlassTouch({ swell: 0, enabled: () => glassTint.value !== null && !props.disabled })
useRipple(halo, { centered: true, disabled: () => props.disabled || glassTint.value !== null })

const checked = computed(() =>
  Array.isArray(model.value) ? props.value !== undefined && model.value.includes(props.value) : Boolean(model.value),
)
watchEffect(
  () => {
    if (input.value) input.value.indeterminate = indeterminate.value
  },
  { flush: 'post' },
)

function onChange(e: Event) {
  const on = (e.target as HTMLInputElement).checked
  let next: boolean | Array<string | number>
  if (Array.isArray(model.value)) {
    const v = props.value as string | number
    next = on ? [...model.value.filter((x) => x !== v), v] : model.value.filter((x) => x !== v)
  } else {
    next = on
  }
  model.value = next
  emit('change', next)
  if (indeterminate.value) {
    indeterminate.value = false
    // The click cleared the native flag; a parent that keeps the mixed state gets it back (the
    // watchEffect above doesn't re-run when the prop never changed).
    void nextTick(() => {
      if (input.value) input.value.indeterminate = indeterminate.value
    })
  }
}

defineExpose({ focus: () => input.value?.focus() })
</script>

<template>
  <label
    :class="[
      'wk-checkbox',
      {
        'wk-checkbox--checked': checked || indeterminate,
        'wk-checkbox--disabled': disabled,
        'wk-checkbox--error': !!error,
        'wk-checkbox--glass': !!glassTint,
        'wk-checkbox--glass-dark': glassTint === 'dark',
      },
      $attrs.class,
    ]"
    :style="($attrs.style as any)"
    :for="inputId"
    v-on="glassTouch"
  >
    <span ref="halo" class="wk-checkbox__control">
      <input
        :id="inputId"
        ref="input"
        v-bind="{ ...$attrs, class: undefined, style: undefined }"
        class="wk-checkbox__input"
        type="checkbox"
        :checked="checked"
        :disabled="disabled"
        :name="name"
        :value="value"
        :required="required"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="joinIds($attrs['aria-describedby'], errorText ? `${inputId}-error` : undefined)"
        @change="onChange"
      />
      <span class="wk-checkbox__box" aria-hidden="true">
        <svg viewBox="0 0 24 24" focusable="false">
          <path v-if="indeterminate" class="wk-checkbox__mark" d="M6 12h12" pathLength="1" />
          <path v-else class="wk-checkbox__mark" d="M5 12.25l4.5 4.5L19 7.25" pathLength="1" />
        </svg>
      </span>
      <!-- The pressed lens: convex, clear (no wash), a slight red/blue split at its rim. -->
      <WGlass
        v-if="glassTint"
        as="span"
        aria-hidden="true"
        class="wk-checkbox__bubble"
        edge="magnify"
        surface="convex-squircle"
        radius="auto"
        :bezel="9"
        :thickness="8"
        :min-scale="0.5"
        :blur="0"
        :specular="0.7"
        :dispersion="0.3"
        tint="none"
      />
    </span>
    <span v-if="label || $slots.default" class="wk-checkbox__label"><slot>{{ label }}</slot></span>
    <!-- aria-hidden keeps the message out of the label's name; aria-describedby still reads it. -->
    <span v-if="errorText" :id="`${inputId}-error`" class="wk-support-text wk-support-text--error" aria-hidden="true">{{ errorText }}</span>
  </label>
</template>
