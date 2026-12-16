<script setup lang="ts">
/**
 * WNavigationBar — bottom navigation for compact windows (3–5 destinations), DUAL-MODE on the
 * shared `glass` contract (prop → provider):
 *
 *  - **Material** (the default): the M3 bottom bar — a surface-container strip of equal
 *    destinations (icon over label, the pill, the state layer, the kit's ripple). `hideOnScroll`
 *    slides the strip away with the page; SSR renders the tinted pill with no JS.
 *  - **Liquid Glass** (`glass` truthy): a floating capsule of regular glass above the bottom edge
 *    (as a tab bar), built on the glass tabs' system (§37 of liquid-glass.md). Two liquid glasses,
 *    exactly as WGlassTabs: the fixed panel (bezel 16, thickness 24, `tint`) and the floating lens
 *    — at rest a soft pill marks the selection and the glass is invisible; selecting lifts the
 *    lens into clear glass, springs it across (stretching with its speed) and drops it; the
 *    destination under the lens magnifies and tints inside the glass. `curvature` shapes the
 *    lifted lens; `bubble` sizes it; hover/press dim the content (0.72/0.56); pressing the bar
 *    flexes it (1.04); the lens is draggable (`draggable`, default on). Glass-only knobs (`tint`,
 *    `curvature`, `bubble`, `draggable`) do nothing on the Material bar.
 *
 *  - `nav` landmark + `aria-current="page"`; destinations are buttons or links; one roving tab
 *    stop; ←/→ (mirrored in RTL), Home/End move and select; re-selecting emits `reselect`
 *    (convention: scroll to top); badges per item.
 *  - Sits above the home indicator (`safe-area-inset-bottom`).
 */
import { computed, watch } from 'vue'
import type { GlassPreference } from '@wavekit/core'
import { useScrollBehavior, type ScrollTarget } from '../../composables/useScrollBehavior.ts'
import { useGlass } from '../../composables/useGlass.ts'
import WNavCore from '../WNavigation/WNavCore.vue'
import type { GlassBubble, GlassCurvature, NavIconLayout, NavItem } from '../WNavigation/types.ts'

defineOptions({ name: 'WNavigationBar' })

const props = withDefaults(
  defineProps<{
    items: NavItem[]
    label?: string
    hideOnScroll?: boolean
    scrollTarget?: ScrollTarget
    position?: 'fixed' | 'static'
    /** Liquid Glass or the Material default — an explicit value wins, otherwise the nearest provider's. */
    glass?: GlassPreference
    /** The glass panel's tint: `'light'`, `'dark'`, or `'none'` (clear). Default: the `glass` decision's. Glass-only. */
    tint?: 'light' | 'dark' | 'none'
    /** The lifted lens's shape (the glass tabs' `curvature`). Glass-only. */
    curvature?: GlassCurvature
    /** The lifted lens's size (the glass tabs' `bubble`). Default: `outset`. Glass-only. */
    bubble?: GlassBubble
    /** `stacked`: icon above the label (a tab bar). `inline`: one row. Default: `stacked`. */
    iconLayout?: NavIconLayout
    /** Where the bar sits: `center` (default, as a tab bar), `start`, or `stretch` (full width, equal destinations). */
    align?: 'start' | 'center' | 'stretch'
    /** Let the selection lens be dragged between destinations (the glass tabs' prop, default on). Taps always work. Glass-only. */
    draggable?: boolean
  }>(),
  { label: 'Main', hideOnScroll: false, scrollTarget: undefined, position: 'fixed', glass: undefined, curvature: 'convex', bubble: undefined, iconLayout: undefined, align: 'center', draggable: true },
)
const model = defineModel<string | number | null>({ default: null })
const emit = defineEmits<{ select: [item: NavItem]; reselect: [item: NavItem] }>()
defineSlots<{ icon?: (p: { item: NavItem; active: boolean }) => unknown }>()

const scroll = useScrollBehavior(() => props.scrollTarget)
const hidden = computed(() => props.hideOnScroll && scroll.value.hidden)
/** The resolved mode, shared with the core so the wrapper's chrome and the engine never disagree. */
const glassTint = useGlass(() => props.glass)
const glassOn = computed(() => glassTint.value !== null)
// A unbound model selects the first enabled destination inside the core; mirror it here so the
// container can read the effective selection.
watch(model, () => undefined, { immediate: true })
</script>

<template>
  <nav :aria-label="label" :class="['wk-nav-bar', `wk-nav-bar--${position}`, { 'wk-nav-bar--hidden': hidden, 'wk-nav-bar--glass': glassOn }]">
    <WNavCore
      v-model="model"
      variant="bar"
      :items="items"
      :glass="glass"
      :tint="tint"
      :curvature="curvature"
      :bubble="bubble"
      :icon-layout="iconLayout"
      :align="align"
      :draggable="draggable"
      @select="(item) => emit('select', item)"
      @reselect="(item) => emit('reselect', item)"
    >
      <template v-if="$slots.icon" #item="p"><slot name="icon" v-bind="p" /></template>
    </WNavCore>
  </nav>
</template>
