<script setup lang="ts">
/**
 * WRadio — a real `<input type="radio">` (visually hidden) with an animated dot.
 *
 * Inside WRadioGroup it takes name / checked / disabled from the group. Standalone it works
 * with its own v-model (checked when `model === value`). The inner dot scales in with a
 * fast spatial spring (slight overshoot in the expressive scheme); the outer ring changes
 * colour with an effects spring. 48 px touch target on every device.
 *
 * `readonly`: focusable and announced (`aria-readonly`), shows its value, but can't be changed —
 * the shared toggle-class state (WSwitch/WCheckbox have it too); change events are swallowed.
 *
 * `glass` (or the site-wide setting, or a glass WRadioGroup; liquid-glass.md §19): the ring is a
 * glass bead, filled with tinted glass when checked, its white dot springing in. While pressed it
 * swells into a clear convex lens (`.wk-radio__bubble`), as the glass switch's knob does.
 */
import { computed, inject, ref, useId } from 'vue'
import { useGlass } from '../../composables/useGlass.ts'
import { useRipple } from '../../composables/useRipple.ts'
import type { GlassPreference } from '../../context.ts'
import WGlass from '../WGlass/WGlass.vue'
import { useGlassTouch } from '../../utils/glassTouch.ts'
import { RADIO_GROUP_KEY, type RadioValue } from '../WRadioGroup/context.ts'
import { joinIds } from '../../utils/ids.ts'

defineOptions({ name: 'WRadio', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    value: RadioValue
    label?: string
    /** Secondary line under the label. */
    description?: string
    disabled?: boolean
    /** Fixed value: focusable and announced, but change events are swallowed (no visual dim, unlike `disabled`). */
    readonly?: boolean
    name?: string
    id?: string
    /** Liquid Glass (`true` adaptive, `'dark'` white text over photos); `false` opts out of the site-wide setting (and of a glass WRadioGroup). */
    glass?: GlassPreference
  }>(),
  { label: undefined, description: undefined, readonly: undefined, name: undefined, id: undefined, glass: undefined },
)
const model = defineModel<RadioValue | null>({ default: null })
const emit = defineEmits<{ change: [value: RadioValue] }>()
defineSlots<{ default?: () => unknown }>()

const group = inject(RADIO_GROUP_KEY, null)
const autoId = useId()
const inputId = computed(() => props.id ?? `wk-radio-${autoId}`)
const descId = `wk-radio-desc-${autoId}`
const halo = ref<HTMLElement | null>(null)
const isDisabled = computed(() => props.disabled || Boolean(group?.disabled.value))
const isReadonly = computed(() => props.readonly === true || Boolean(group?.readonly.value))
const glassTint = useGlass(() => props.glass)
// The press that shows the lens: tracked, as iOS applies `:active` to a label unreliably.
const glassTouch = useGlassTouch({ swell: 0, enabled: () => glassTint.value !== null && !isDisabled.value && !isReadonly.value })
useRipple(halo, { centered: true, disabled: () => isDisabled.value || glassTint.value !== null })

const checked = computed(() => (group ? group.model.value === props.value : model.value === props.value))
const error = computed(() => Boolean(group?.error.value))

function onChange() {
  // Readonly: the input stays focusable (announced via aria-readonly), but the value is fixed.
  if (isReadonly.value) return
  if (group) group.select(props.value)
  else model.value = props.value
  emit('change', props.value)
}
</script>

<template>
  <label
    :class="[
      'wk-radio',
      {
        'wk-radio--checked': checked,
        'wk-radio--disabled': isDisabled,
        'wk-radio--readonly': isReadonly,
        'wk-radio--error': error,
        'wk-radio--glass': !!glassTint,
        'wk-radio--glass-dark': glassTint === 'dark',
      },
      $attrs.class,
    ]"
    :style="($attrs.style as any)"
    :for="inputId"
    v-on="glassTouch"
  >
    <span ref="halo" class="wk-radio__control">
      <input
        :id="inputId"
        v-bind="{ ...$attrs, class: undefined, style: undefined }"
        class="wk-radio__input"
        type="radio"
        :name="group?.name.value ?? name"
        :value="String(value)"
        :checked="checked"
        :disabled="isDisabled"
        :aria-readonly="isReadonly ? 'true' : undefined"
        :aria-describedby="joinIds($attrs['aria-describedby'], description ? descId : undefined)"
        @change="onChange"
      />
      <span class="wk-radio__ring" aria-hidden="true"><span class="wk-radio__dot" /></span>
      <!-- The pressed lens: convex, clear (no wash), a slight red/blue split at its rim. -->
      <WGlass
        v-if="glassTint"
        as="span"
        aria-hidden="true"
        class="wk-radio__bubble"
        edge="magnify"
        surface="convex-circle"
        radius="auto"
        :bezel="10"
        :thickness="9"
        :min-scale="0.5"
        :blur="0"
        :specular="0.7"
        :dispersion="0.3"
        tint="none"
      />
    </span>
    <span v-if="label || description || $slots.default" class="wk-radio__text">
      <span class="wk-radio__label"><slot>{{ label }}</slot></span>
      <span v-if="description" :id="descId" class="wk-radio__desc">{{ description }}</span>
    </span>
  </label>
</template>
