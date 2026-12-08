<script setup lang="ts">
/**
 * One rolling digit. The strip holds the locale's ten digit glyphs twice (0–9 0–9) so a roll
 * can always continue in the trend's direction: 9 → 0 while counting up rolls *up* through
 * the second copy, then silently snaps back to the first copy (identical pixels).
 */
import { nextTick, ref, watch } from 'vue'

defineOptions({ name: 'WNumberFlowDigit' })
const props = defineProps<{ digit: number; glyphs: string[]; dir: number }>()
const pos = ref(props.digit)
const instant = ref(false)
const el = ref<HTMLElement | null>(null)

watch(
  () => props.digit,
  async (n) => {
    const cur = pos.value % 10
    let start = cur
    let target = n
    if (props.dir > 0 && n < cur) target = n + 10
    else if (props.dir < 0 && n > cur) start = cur + 10
    instant.value = true
    pos.value = start
    await nextTick()
    void el.value?.offsetHeight // commit the snap before animating
    instant.value = false
    pos.value = target
  },
)
</script>

<template>
  <span ref="el" :class="['wk-number-flow__digit', { 'wk-number-flow__digit--instant': instant }]">
    <span class="wk-number-flow__strip" :style="{ transform: `translateY(${-pos * 5}%)` }">
      <span v-for="i in 20" :key="i" class="wk-number-flow__cell">{{ glyphs[(i - 1) % 10] }}</span>
    </span>
  </span>
</template>
