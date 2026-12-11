<script setup lang="ts">
/**
 * WSlideGroupItem — one item of a WSlideGroup that can be selected. It draws nothing itself: the
 * default slot receives `{ selected, toggle, select, disabled }` and renders the item (a chip, a
 * card, a toggle button), which carries its own semantics. For example, a button gets
 * `:aria-pressed="selected"`.
 *
 * `value` identifies it in the group's `v-model`; without one it is not selectable. `disabled`
 * (or a disabled group) makes `toggle`/`select` do nothing.
 */
import { computed, inject, onBeforeUnmount, onMounted, ref } from 'vue'
import { SLIDE_GROUP_KEY, type SlideValue } from './context.ts'

defineOptions({ name: 'WSlideGroupItem' })

const props = defineProps<{ value?: SlideValue; disabled?: boolean }>()
defineSlots<{ default?: (props: { selected: boolean; toggle: () => void; select: (on: boolean) => void; disabled: boolean }) => unknown }>()

const group = inject(SLIDE_GROUP_KEY, null)
const el = ref<HTMLElement | null>(null)
const isDisabled = computed(() => props.disabled || !!group?.disabled)
const selected = computed(() => props.value !== undefined && !!group?.isSelected(props.value))

let unregister = () => {}
onMounted(() => {
  if (group) unregister = group.register({ value: () => props.value, disabled: () => isDisabled.value, el: () => el.value })
})
onBeforeUnmount(() => unregister())

function select(on: boolean) {
  if (isDisabled.value || props.value === undefined || !group) return
  group.select(props.value, on)
}
const toggle = () => select(!selected.value)
</script>

<template>
  <div ref="el" :class="['wk-slide-group__item', { 'wk-slide-group__item--selected': selected, 'wk-slide-group__item--disabled': isDisabled }]">
    <slot :selected="selected" :toggle="toggle" :select="select" :disabled="isDisabled" />
  </div>
</template>
