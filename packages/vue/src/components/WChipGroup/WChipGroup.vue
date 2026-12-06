<script setup lang="ts">
/**
 * WChipGroup — groups filter chips under one v-model (single value or array).
 *
 * Layout adapts to the device: `scroll` (default on compact windows) keeps chips on a single
 * line that scrolls horizontally with scroll-snap and edge fades — the pattern people know
 * from every mobile app — while `wrap` (default elsewhere) lets them flow onto new lines.
 */
import { computed, provide, toRef } from 'vue'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'
import { CHIP_GROUP_KEY, type ChipValue } from './context.ts'

defineOptions({ name: 'WChipGroup' })

const props = withDefaults(
  defineProps<{
    multiple?: boolean
    /** Single-select: forbid deselecting the active chip. */
    mandatory?: boolean
    layout?: 'auto' | 'wrap' | 'scroll'
    label?: string
    disabled?: boolean
  }>(),
  { layout: 'auto', label: undefined },
)
const model = defineModel<ChipValue | ChipValue[] | null>({ default: null })
const emit = defineEmits<{ change: [value: ChipValue | ChipValue[] | null] }>()
defineSlots<{ default?: () => unknown }>()

const sizeClass = useWindowSizeClass()
const scroll = computed(() => props.layout === 'scroll' || (props.layout === 'auto' && sizeClass.value === 'compact'))

provide(CHIP_GROUP_KEY, {
  disabled: toRef(props, 'disabled'),
  isSelected: (v) => (Array.isArray(model.value) ? model.value.includes(v) : model.value === v),
  toggle(v) {
    let next: ChipValue | ChipValue[] | null
    if (props.multiple) {
      const cur = Array.isArray(model.value) ? model.value : model.value == null ? [] : [model.value]
      next = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]
      if (props.mandatory && (next as ChipValue[]).length === 0) return
    } else {
      next = model.value === v ? (props.mandatory ? v : null) : v
    }
    model.value = next
    emit('change', next)
  },
})
</script>

<template>
  <div role="group" :aria-label="label" :class="['wk-chip-group', scroll ? 'wk-chip-group--scroll' : 'wk-chip-group--wrap']">
    <slot />
  </div>
</template>

<style>
@layer wavekit.components {
  .wk-chip-group { display: flex; gap: 8px; }
  .wk-chip-group--wrap { flex-wrap: wrap; }
  .wk-chip-group--scroll {
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scroll-snap-type: x proximity;
    scroll-padding-inline: 16px;
    scrollbar-width: none;
    padding-block: 4px;
    -webkit-mask: linear-gradient(to right, transparent, #000 16px, #000 calc(100% - 16px), transparent);
    mask: linear-gradient(to right, transparent, #000 16px, #000 calc(100% - 16px), transparent);
    padding-inline: 16px;
  }
  .wk-chip-group--scroll::-webkit-scrollbar { display: none; }
  .wk-chip-group--scroll > * { scroll-snap-align: start; flex: none; }
}
</style>
