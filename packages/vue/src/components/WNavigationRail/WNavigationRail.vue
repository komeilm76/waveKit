<script setup lang="ts">
/**
 * WNavigationRail — a vertical navigation rail on the leading edge, DUAL-MODE on the shared
 * `glass` contract (prop → provider):
 *
 *  - **Material** (the default): the M3 rail — a 96px surface column of centred destinations
 *    (icon over label, the pill, the state layer, the kit's ripple); `expanded` widens it to
 *    240px and turns the destinations into inline rows, both phases at once.
 *  - **Liquid Glass** (`glass` truthy): a vertical liquid-glass capsule (iOS 26 sidebar), built
 *    on the glass tabs' system (§37 of liquid-glass.md). Two liquid glasses, exactly as
 *    WGlassTabs: the fixed panel (bezel 16, thickness 24, `tint`) holding the header (menu
 *    button, FAB), the destinations and the footer; the floating lens — at rest a soft pill
 *    marks the selection and the glass is invisible; selecting lifts the lens into clear glass,
 *    springs it across (stretching with its speed) and drops it. `expanded`: the panel widens
 *    (88 → 224 px) and the destinations become inline rows — the panel widens first and the
 *    content follows after a slight delay; collapsing narrows the content first and closes the
 *    panel after a short delay (reduced motion applies both at once). The lens is draggable
 *    (`draggable`, default on). Glass-only knobs (`tint`, `curvature`, `bubble`, `draggable`)
 *    do nothing on the Material rail.
 *
 *  - `nav` landmark + `aria-current="page"`; destinations are buttons or links; badges per item;
 *    one roving tab stop, ↑/↓ (←/→ on a bar), Home/End; hover/press/focus/disabled per kit.
 */
import { computed, ref, watch } from 'vue'
import type { GlassPreference } from '@wavekit/core'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'
import { useGlass } from '../../composables/useGlass.ts'
import WNavCore from '../WNavigation/WNavCore.vue'
import type { GlassBubble, GlassCurvature, NavIconLayout, NavItem } from '../WNavigation/types.ts'

defineOptions({ name: 'WNavigationRail' })

const props = withDefaults(
  defineProps<{
    items: NavItem[]
    label?: string
    expanded?: boolean
    /** Vertical alignment of destinations. */
    align?: 'start' | 'center'
    /** Liquid Glass or the Material default — an explicit value wins, otherwise the nearest provider's. */
    glass?: GlassPreference
    /** The panel glass's tint: `'light'`, `'dark'`, or `'none'` (clear). Default: the `glass` decision's. Glass-only. */
    tint?: 'light' | 'dark' | 'none'
    /** The lifted lens's shape (the glass tabs' `curvature`). Glass-only. */
    curvature?: GlassCurvature
    /** The lifted lens's size (the glass tabs' `bubble`). Default: `outset`. Glass-only. */
    bubble?: GlassBubble
    /** Force the destination layout; default stacked collapsed and inline expanded. */
    iconLayout?: NavIconLayout
    /** Let the selection lens be dragged between destinations (the glass tabs' prop, default on). Taps always work. Glass-only. */
    draggable?: boolean
  }>(),
  { label: 'Main', expanded: undefined, align: 'start', glass: undefined, curvature: 'convex', bubble: undefined, iconLayout: undefined, draggable: true },
)
const model = defineModel<string | number | null>({ default: null })
const emit = defineEmits<{ select: [item: NavItem]; reselect: [item: NavItem] }>()
defineSlots<{ header?: () => unknown; footer?: () => unknown; icon?: (p: { item: NavItem; active: boolean }) => unknown }>()

const reduced = useReducedMotion()
/** The resolved mode, shared with the core so the wrapper's chrome and the engine never disagree. */
const glassTint = useGlass(() => props.glass)
const glassOn = computed(() => glassTint.value !== null)
/* The panel and the content morph in TWO PHASES (§34, GLASS ONLY): expanding runs the panel's
   width first and widens the content (inline rows) after a slight delay; collapsing narrows the
   content first and closes the panel after a short delay. `wide` drives the panel class, `inline`
   the destinations' layout. Reduced motion — and the MATERIAL rail — apply both at once. */
const wide = ref(props.expanded ?? false)
const inline_ = ref(props.expanded ?? false)
let phaseTimer: ReturnType<typeof setTimeout> | undefined
const EXPAND_CONTENT_DELAY = 260
const COLLAPSE_WIDTH_DELAY = 220
watch(
  () => props.expanded ?? false,
  (v) => {
    clearTimeout(phaseTimer)
    if (reduced.value || !glassOn.value || wide.value === v) {
      wide.value = v
      inline_.value = v
      return
    }
    if (v) {
      wide.value = true
      phaseTimer = setTimeout(() => (inline_.value = true), EXPAND_CONTENT_DELAY)
    } else {
      inline_.value = false
      phaseTimer = setTimeout(() => (wide.value = false), COLLAPSE_WIDTH_DELAY)
    }
  },
  { immediate: true },
)
</script>

<template>
  <nav
    :aria-label="label"
    :class="['wk-nav-rail', `wk-nav-rail--${align}`, { 'wk-nav-rail--wide': wide, 'wk-nav-rail--expanded': inline_, 'wk-nav-rail--glass': glassOn }]"
  >
    <WNavCore
      v-model="model"
      variant="rail"
      :items="items"
      :glass="glass"
      :tint="tint"
      :curvature="curvature"
      :bubble="bubble"
      :icon-layout="iconLayout ?? (inline_ ? 'inline' : 'stacked')"
      :draggable="draggable"
      @select="(item) => emit('select', item)"
      @reselect="(item) => emit('reselect', item)"
    >
      <template v-if="$slots.header" #before-list><div class="wk-nav-rail__header"><slot name="header" /></div></template>
      <template v-if="$slots.footer" #after-list><div class="wk-nav-rail__footer"><slot name="footer" /></div></template>
      <template v-if="$slots.icon" #item="p"><slot name="icon" v-bind="p" /></template>
    </WNavCore>
  </nav>
</template>
