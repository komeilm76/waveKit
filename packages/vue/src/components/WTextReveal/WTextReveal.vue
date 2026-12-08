<script setup lang="ts">
/**
 * WTextReveal — headline / paragraph reveal by word or character, with a stagger.
 *
 * Effects: `fade-up`, `blur` (focus pull), `mask` (each word rises from behind a line —
 * the editorial classic), `fade`. Triggered on mount or when scrolled into view.
 *
 * Screen-reader safe: the sentence is read once from a visually hidden copy; the split spans
 * are `aria-hidden`, so nobody hears "H… e… l… l… o". Splitting is grapheme-aware (emoji,
 * accents, Indic scripts). The total stagger is capped (≤ 1.2 s) so long text never drags.
 * Reduced motion: words just fade, no movement or blur.
 */
import { splitText } from '@wavekit/core'
import { computed, onMounted, ref } from 'vue'
import { useInView } from '../../composables/useInView.ts'

defineOptions({ name: 'WTextReveal' })

const props = withDefaults(
  defineProps<{
    text: string
    as?: string
    by?: 'word' | 'char'
    effect?: 'fade-up' | 'blur' | 'mask' | 'fade'
    trigger?: 'mount' | 'in-view'
    /** ms between units (default 60 per word, 22 per character). */
    stagger?: number
    /** ms before the first unit. */
    delay?: number
  }>(),
  { as: 'p', by: 'word', effect: 'fade-up', trigger: 'in-view', stagger: undefined, delay: 0 },
)

const el = ref<HTMLElement | null>(null)
const tokens = computed(() => splitText(props.text))
const units = computed(() =>
  props.by === 'char' ? tokens.value.reduce((n, t) => n + t.chars.length, 0) : tokens.value.filter((t) => t.type === 'word').length,
)
const each = computed(() => {
  const base = props.stagger ?? (props.by === 'char' ? 22 : 60)
  return Math.min(base, 1200 / Math.max(1, units.value))
})
const inView = useInView(el, { once: true, amount: 0.3 })
const mounted = ref(false)
onMounted(() => requestAnimationFrame(() => (mounted.value = true)))
const shown = computed(() => (props.trigger === 'mount' ? mounted.value : inView.value))
</script>

<template>
  <component
    :is="as"
    ref="el"
    :class="['wk-text-reveal', `wk-text-reveal--${effect}`, { 'wk-text-reveal--in': shown }]"
    :style="{ '--_each': `${each}ms`, '--_delay': `${delay}ms` }"
  >
    <span class="wk-visually-hidden">{{ text }}</span>
    <span :key="text" class="wk-text-reveal__visual" aria-hidden="true">
      <template v-for="(t, i) in tokens" :key="i">
        <template v-if="t.type === 'space'">{{ t.text }}</template>
        <span v-else class="wk-text-reveal__word">
          <template v-if="by === 'char'">
            <span v-for="(c, j) in t.chars" :key="j" class="wk-text-reveal__unit" :style="{ '--i': t.charOffset + j }">{{ c }}</span>
          </template>
          <span v-else class="wk-text-reveal__unit" :style="{ '--i': t.index }">{{ t.text }}</span>
        </span>
      </template>
    </span>
  </component>
</template>
