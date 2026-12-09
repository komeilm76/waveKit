<script setup lang="ts">
/**
 * WNumberFlow — animated numbers (odometer). Each digit rolls to its new value on a spring;
 * digits are keyed by **place value**, so 999 → 1 000 adds one digit (sliding in) instead of
 * re-rendering everything. Any `Intl.NumberFormat` options (currency, percent, compact,
 * units, signs) and numbering system (Arabic-Indic, Persian…) work.
 *
 * RTL: numbers read left-to-right in every script, so the glyph row is always LTR (bidi-isolated);
 * formats carrying RTL marks/units (Hebrew currency, Arabic units) are ordered as plain text would be.
 *
 * Accessibility: screen readers get the formatted value once, from a visually hidden copy;
 * the animated glyphs are `aria-hidden`. Reduced motion: digits change instantly.
 */
import { digitGlyphs, numberParts, visualNumberParts } from '@wavekit/core'
import { computed, ref, watch } from 'vue'
import NumberFlowDigit from './NumberFlowDigit.vue'

defineOptions({ name: 'WNumberFlow' })

const props = withDefaults(
  defineProps<{
    value: number
    locales?: string | string[]
    format?: Intl.NumberFormatOptions
    /** Roll direction: follow the change (`auto`), always `up`/`down`, or shortest path (`none`). */
    trend?: 'auto' | 'up' | 'down' | 'none'
  }>(),
  { locales: undefined, format: () => ({}), trend: 'auto' },
)

const formatter = computed(() => new Intl.NumberFormat(props.locales, props.format))
// Visual LTR order — the glyph row is laid out `direction: ltr` so digits never reverse in RTL.
const parts = computed(() => visualNumberParts(numberParts(props.value, props.locales, props.format)))
const glyphs = computed(() => digitGlyphs(props.locales, formatter.value.resolvedOptions().numberingSystem))
const text = computed(() => formatter.value.format(props.value))
const dir = ref(0)
watch(
  () => props.value,
  (n, o) => {
    dir.value = props.trend === 'up' ? 1 : props.trend === 'down' ? -1 : props.trend === 'none' ? 0 : Math.sign(n - o)
  },
)
</script>

<template>
  <span :class="['wk-number-flow', { 'wk-number-flow--up': dir > 0, 'wk-number-flow--down': dir < 0 }]">
    <span class="wk-visually-hidden">{{ text }}</span>
    <TransitionGroup tag="span" name="wk-number-flow" class="wk-number-flow__parts" aria-hidden="true">
      <template v-for="p in parts" :key="p.key">
        <NumberFlowDigit v-if="p.type === 'digit'" :digit="p.digit!" :glyphs="glyphs" :dir="dir" />
        <span v-else class="wk-number-flow__symbol">{{ p.text }}</span>
      </template>
    </TransitionGroup>
  </span>
</template>
