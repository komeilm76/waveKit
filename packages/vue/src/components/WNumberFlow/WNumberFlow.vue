<script setup lang="ts">
/**
 * WNumberFlow — animated numbers (odometer). Each digit rolls to its new value on a spring;
 * digits are keyed by **place value**, so 999 → 1 000 adds one digit (sliding in) instead of
 * re-rendering everything. Any `Intl.NumberFormat` options (currency, percent, compact,
 * units, signs) and numbering system (Arabic-Indic, Persian…) work.
 *
 * Accessibility: screen readers get the formatted value once, from a visually hidden copy;
 * the animated glyphs are `aria-hidden`. Reduced motion: digits change instantly.
 */
import { digitGlyphs, numberParts } from '@wavekit/core'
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
const parts = computed(() => numberParts(props.value, props.locales, props.format))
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

<style>
@layer wavekit.components {
  .wk-number-flow {
    --_lh: 1.2em;
    position: relative;
    display: inline-flex;
    font-variant-numeric: tabular-nums;
    line-height: var(--_lh);
    white-space: nowrap;
  }
  .wk-number-flow__parts { position: relative; display: inline-flex; align-items: flex-start; }
  .wk-number-flow__digit {
    position: relative;
    display: inline-block;
    block-size: var(--_lh);
    overflow: hidden;
    /* soft edges while rolling */
    -webkit-mask-image: linear-gradient(transparent 0, #000 18%, #000 82%, transparent 100%);
    mask-image: linear-gradient(transparent 0, #000 18%, #000 82%, transparent 100%);
  }
  .wk-number-flow__strip {
    display: flex;
    flex-direction: column;
    transition: transform var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial);
  }
  .wk-number-flow__digit--instant .wk-number-flow__strip { transition: none; }
  .wk-number-flow__cell { display: block; block-size: var(--_lh); text-align: center; }
  .wk-number-flow__symbol { display: inline-block; white-space: pre; }
  /* digits / symbols entering and leaving */
  .wk-number-flow-enter-active, .wk-number-flow-leave-active, .wk-number-flow-move {
    transition:
      transform var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial),
      opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  .wk-number-flow-leave-active { position: absolute; }
  .wk-number-flow-enter-from, .wk-number-flow-leave-to { opacity: 0; transform: translateY(-0.4em) scale(0.6); }
  .wk-number-flow--down .wk-number-flow-enter-from, .wk-number-flow--down .wk-number-flow-leave-to { transform: translateY(0.4em) scale(0.6); }
  @media (prefers-reduced-motion: reduce) {
    .wk-number-flow__strip, .wk-number-flow-enter-active, .wk-number-flow-leave-active, .wk-number-flow-move { transition: none; }
  }
  [data-wk-reduced-motion='true'] :is(.wk-number-flow__strip, .wk-number-flow-enter-active, .wk-number-flow-leave-active, .wk-number-flow-move) { transition: none; }
}
</style>
