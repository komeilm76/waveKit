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
import { computed, ref } from 'vue'
import { focusLeaves } from '../../utils/focus.ts'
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
    /** Form field name (selection modes): one hidden input per selected value. */
    name?: string
    /** Error state (`aria-invalid`), e.g. from `useForm`. A string message is not rendered: show it next to the group. */
    error?: string | boolean
  }>(),
  { items: () => [], variant: 'standard', buttonVariant: 'tonal', color: 'primary', size: 'md', select: 'none', label: undefined, name: undefined, error: undefined },
)
const model = defineModel<ButtonGroupValue | ButtonGroupValue[] | null>({ default: null })
/** `change` fires when a click changes the selection; `blur` once focus leaves the whole group. */
const emit = defineEmits<{
  click: [value: ButtonGroupValue, e: MouseEvent]
  change: [value: ButtonGroupValue | ButtonGroupValue[] | null]
  blur: [e: FocusEvent]
}>()
const root = ref<HTMLElement | null>(null)
defineSlots<{ default?: () => unknown }>()

const selected = computed(() => new Set<ButtonGroupValue>(Array.isArray(model.value) ? model.value : model.value == null ? [] : [model.value]))
const isSelected = (v: ButtonGroupValue) => selected.value.has(v)

function onClick(item: ButtonGroupItem, e: MouseEvent) {
  emit('click', item.value, e)
  let next: ButtonGroupValue | ButtonGroupValue[] | null
  if (props.select === 'single') {
    if (isSelected(item.value)) {
      if (props.mandatory) return
      next = null
    } else next = item.value
  } else if (props.select === 'multiple') {
    const set = new Set(selected.value)
    if (set.has(item.value)) set.delete(item.value)
    else set.add(item.value)
    next = props.items.map((i) => i.value).filter((v) => set.has(v))
  } else return
  model.value = next
  emit('change', next)
}
</script>

<template>
  <div
    ref="root"
    role="group"
    :aria-label="label"
    :aria-invalid="error ? 'true' : undefined"
    :class="['wk-button-group', `wk-button-group--${variant}`, `wk-button-group--${size}`, { 'wk-button-group--block': block, 'wk-button-group--error': !!error }]"
    @focusout="(e: FocusEvent) => focusLeaves(e, root) && emit('blur', e)"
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
    <template v-if="name && select !== 'none'"><input v-for="v in selected" :key="String(v)" type="hidden" :name="name" :value="String(v)" /></template>
  </div>
</template>
