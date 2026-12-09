<script setup lang="ts">
/**
 * WRadio — a real `<input type="radio">` (visually hidden) with an animated dot.
 *
 * Inside WRadioGroup it takes name / checked / disabled from the group. Standalone it works
 * with its own v-model (checked when `model === value`). The inner dot scales in with a
 * fast spatial spring (slight overshoot in the expressive scheme); the outer ring changes
 * colour with an effects spring. 48 px touch target on every device.
 */
import { computed, inject, ref, useId } from 'vue'
import { useRipple } from '../../composables/useRipple.ts'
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
    name?: string
    id?: string
  }>(),
  { label: undefined, description: undefined, name: undefined, id: undefined },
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
useRipple(halo, { centered: true, disabled: () => isDisabled.value })

const checked = computed(() => (group ? group.model.value === props.value : model.value === props.value))
const error = computed(() => Boolean(group?.error.value))

function onChange() {
  if (group) group.select(props.value)
  else model.value = props.value
  emit('change', props.value)
}
</script>

<template>
  <label
    :class="[
      'wk-radio',
      { 'wk-radio--checked': checked, 'wk-radio--disabled': isDisabled, 'wk-radio--error': error },
      $attrs.class,
    ]"
    :style="($attrs.style as any)"
    :for="inputId"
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
        :aria-describedby="joinIds($attrs['aria-describedby'], description ? descId : undefined)"
        @change="onChange"
      />
      <span class="wk-radio__ring" aria-hidden="true"><span class="wk-radio__dot" /></span>
    </span>
    <span v-if="label || description || $slots.default" class="wk-radio__text">
      <span class="wk-radio__label"><slot>{{ label }}</slot></span>
      <span v-if="description" :id="descId" class="wk-radio__desc">{{ description }}</span>
    </span>
  </label>
</template>
