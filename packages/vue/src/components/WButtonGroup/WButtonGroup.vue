<script setup lang="ts">
/**
 * WButtonGroup — M3 Expressive button groups.
 *
 *  - `standard`: separate buttons that **shape-shift on press**: the pressed button widens
 *    and its neighbours yield the space (one spring, so the row feels physically connected),
 *    and its corners tighten.
 *  - `connected`: one segmented control — 2 px gaps, small inner corners, round outer corners;
 *    the **selected button morphs to fully round**.
 *
 * Selection (`select="single" | "multiple"`): toggle buttons with `aria-pressed`, `v-model`
 * is the value (single) or an array (multiple). `mandatory` keeps one selected in single
 * mode. Works with `items` or with WButtons in the default slot (shape behaviour only).
 */
import { computed } from 'vue'
import WButton from '../WButton/WButton.vue'
import type { ButtonColor, ButtonSize, ButtonVariant } from '../WButton/types.ts'
import type { ButtonGroupItem, ButtonGroupValue } from './types.ts'

defineOptions({ name: 'WButtonGroup' })

const props = withDefaults(
  defineProps<{
    items?: ButtonGroupItem[]
    variant?: 'standard' | 'connected'
    /** Button style for unselected items. Selected items use `filled`. */
    buttonVariant?: ButtonVariant
    color?: ButtonColor
    size?: ButtonSize
    select?: 'none' | 'single' | 'multiple'
    mandatory?: boolean
    label?: string
    block?: boolean
  }>(),
  { items: () => [], variant: 'standard', buttonVariant: 'tonal', color: 'primary', size: 'md', select: 'none', label: undefined },
)
const model = defineModel<ButtonGroupValue | ButtonGroupValue[] | null>({ default: null })
const emit = defineEmits<{ click: [value: ButtonGroupValue, e: MouseEvent] }>()
defineSlots<{ default?: () => unknown }>()

const selected = computed(() => new Set<ButtonGroupValue>(Array.isArray(model.value) ? model.value : model.value == null ? [] : [model.value]))
const isSelected = (v: ButtonGroupValue) => selected.value.has(v)

function onClick(item: ButtonGroupItem, e: MouseEvent) {
  emit('click', item.value, e)
  if (props.select === 'single') {
    if (isSelected(item.value)) {
      if (!props.mandatory) model.value = null
    } else model.value = item.value
  } else if (props.select === 'multiple') {
    const next = new Set(selected.value)
    if (next.has(item.value)) next.delete(item.value)
    else next.add(item.value)
    model.value = props.items.map((i) => i.value).filter((v) => next.has(v))
  }
}
</script>

<template>
  <div
    role="group"
    :aria-label="label"
    :class="['wk-button-group', `wk-button-group--${variant}`, `wk-button-group--${size}`, { 'wk-button-group--block': block }]"
  >
    <slot>
      <WButton
        v-for="item in items"
        :key="item.value"
        :variant="select !== 'none' && isSelected(item.value) ? 'filled' : buttonVariant"
        :color="color"
        :size="size"
        :icon="!item.label"
        :disabled="item.disabled"
        :aria-label="item.ariaLabel"
        :aria-pressed="select === 'none' ? undefined : isSelected(item.value) ? 'true' : 'false'"
        :class="{ 'wk-button--selected': select !== 'none' && isSelected(item.value) }"
        @click="onClick(item, $event)"
      >
        <template v-if="item.icon" #leading><span class="wk-button-group__svg" aria-hidden="true" v-html="item.icon" /></template>
        <template v-if="item.label" #default>{{ item.label }}</template>
      </WButton>
    </slot>
  </div>
</template>
