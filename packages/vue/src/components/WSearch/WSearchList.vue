<script setup lang="ts">
/**
 * Internal: the suggestion listbox of WSearch, shared by the docked and the full-screen view.
 * Options are not focusable — the input keeps focus and points at the active one with
 * aria-activedescendant.
 */
import { highlightSegments, type TextMatch } from '@wavekit/core'
import type { SelectOption } from '../WSelect/types.ts'

defineOptions({ name: 'WSearchList' })

defineProps<{
  id: string
  label: string
  results: Array<{ item: SelectOption; index: number; match: TextMatch | null }>
  active: number
  optionId: (index: number) => string
  status?: string
}>()
const emit = defineEmits<{ choose: [index: number]; hover: [index: number] }>()
defineSlots<{ suggestion?: (p: { option: SelectOption; match: TextMatch | null }) => unknown }>()
</script>

<template>
  <ul :id="id" class="wk-select__list wk-search__list" role="listbox" :aria-label="label">
    <li
      v-for="(r, i) in results"
      :id="optionId(i)"
      :key="r.item.value"
      role="option"
      :class="['wk-select__option', 'wk-search__option', { 'wk-select__option--active': i === active }]"
      :aria-selected="i === active ? 'true' : 'false'"
      :aria-disabled="r.item.disabled ? 'true' : undefined"
      @pointerdown.prevent
      @click="emit('choose', i)"
      @pointermove="!r.item.disabled && i !== active && emit('hover', i)"
    >
      <slot name="suggestion" :option="r.item" :match="r.match">
        <svg class="wk-search__option-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="m19.6 21-6.3-6.3q-.75.6-1.73.95T9.5 16q-2.73 0-4.61-1.89T3 9.5q0-2.73 1.89-4.61T9.5 3q2.73 0 4.61 1.89T16 9.5q0 1.1-.35 2.08t-.95 1.72l6.3 6.3ZM9.5 14q1.88 0 3.19-1.31T14 9.5q0-1.88-1.31-3.19T9.5 5Q7.63 5 6.31 6.31T5 9.5q0 1.88 1.31 3.19T9.5 14Z" fill="currentColor" />
        </svg>
        <span class="wk-select__text">
          <span class="wk-select__option-label">
            <template v-for="(seg, k) in highlightSegments(r.item.label, r.match?.ranges ?? [])" :key="k">
              <mark v-if="seg.match" class="wk-combobox__mark">{{ seg.text }}</mark>
              <template v-else>{{ seg.text }}</template>
            </template>
          </span>
          <span v-if="r.item.description" class="wk-select__option-desc">{{ r.item.description }}</span>
        </span>
      </slot>
    </li>
    <li v-if="status" class="wk-combobox__status" role="presentation">{{ status }}</li>
  </ul>
</template>
