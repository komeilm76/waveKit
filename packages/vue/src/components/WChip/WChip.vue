<script setup lang="ts">
/**
 * WChip — M3 chip in four flavours:
 *  - `assist`     (default) a button for a contextual action ("Add to calendar")
 *  - `filter`     a toggle: `aria-pressed`, check mark that grows in with a spatial spring,
 *                 width change animated so neighbours slide instead of jumping
 *  - `input`      a piece of user input ("john@doe.com") with a remove button; Backspace /
 *                 Delete on the focused chip removes it (like editing text)
 *  - `suggestion` a quick reply / suggested query
 *
 * Inside WChipGroup, filter chips are driven by the group's v-model via `value`.
 */
import { computed, inject, ref } from 'vue'
import { useRipple } from '../../composables/useRipple.ts'
import { CHIP_GROUP_KEY, type ChipValue } from '../WChipGroup/context.ts'

// class/style go on the root; everything else (aria-label, data-*, listeners) on the action element.
defineOptions({ name: 'WChip', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    variant?: 'assist' | 'filter' | 'input' | 'suggestion'
    label?: string
    value?: ChipValue
    elevated?: boolean
    disabled?: boolean
    /** Accessible label of the remove button (input chips). */
    removeLabel?: string
    href?: string
  }>(),
  { variant: 'assist', label: undefined, value: undefined, removeLabel: undefined, href: undefined },
)
const selected = defineModel<boolean>('selected', { default: false })
const emit = defineEmits<{ click: [e: MouseEvent]; remove: [] }>()
defineSlots<{ default?: () => unknown; leading?: () => unknown; trailing?: () => unknown }>()

const group = inject(CHIP_GROUP_KEY, null)
const root = ref<HTMLElement | null>(null)
const isDisabled = computed(() => props.disabled || Boolean(group?.disabled.value))
useRipple(root, { disabled: () => isDisabled.value })

const isFilter = computed(() => props.variant === 'filter')
const isOn = computed(() => (isFilter.value && group && props.value !== undefined ? group.isSelected(props.value) : selected.value))

function onClick(e: MouseEvent) {
  if (isDisabled.value) return
  if (isFilter.value) {
    if (group && props.value !== undefined) group.toggle(props.value)
    else selected.value = !selected.value
  }
  emit('click', e)
}
function onKeydown(e: KeyboardEvent) {
  if (props.variant === 'input' && (e.key === 'Backspace' || e.key === 'Delete') && !isDisabled.value) {
    e.preventDefault()
    emit('remove')
  }
}
</script>

<template>
  <span
    :class="[
      'wk-chip',
      `wk-chip--${variant}`,
      {
        'wk-chip--selected': isOn,
        'wk-chip--elevated': elevated,
        'wk-chip--disabled': isDisabled,
        'wk-chip--has-leading': $slots.leading || (isFilter && isOn),
      },
      $attrs.class,
    ]"
    :style="($attrs.style as any)"
  >
    <component
      :is="href ? 'a' : 'button'"
      ref="root"
      class="wk-chip__action"
      :type="href ? undefined : 'button'"
      :href="href && !isDisabled ? href : undefined"
      :disabled="!href && isDisabled ? true : undefined"
      :aria-disabled="href && isDisabled ? 'true' : undefined"
      :aria-pressed="isFilter ? (isOn ? 'true' : 'false') : undefined"
      @click="onClick"
      @keydown="onKeydown"
      v-bind="{ ...$attrs, class: undefined, style: undefined }"
    >
      <span v-if="$slots.leading || isFilter" class="wk-chip__leading" aria-hidden="true">
        <svg v-if="isFilter && isOn" class="wk-chip__check" viewBox="0 0 24 24"><path d="M9.55 18 3.85 12.3l1.43-1.43 4.27 4.28 9.17-9.18 1.43 1.43Z" fill="currentColor" /></svg>
        <slot v-else name="leading" />
      </span>
      <span class="wk-chip__label"><slot>{{ label }}</slot></span>
      <span v-if="$slots.trailing && variant !== 'input'" class="wk-chip__trailing" aria-hidden="true"><slot name="trailing" /></span>
    </component>
    <button
      v-if="variant === 'input'"
      type="button"
      class="wk-chip__remove"
      tabindex="-1"
      :disabled="isDisabled"
      :aria-label="removeLabel ?? `Remove ${label ?? ''}`.trim()"
      @click.stop="emit('remove')"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" fill="currentColor" /></svg>
    </button>
  </span>
</template>
