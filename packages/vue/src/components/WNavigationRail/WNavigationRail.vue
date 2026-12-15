<script setup lang="ts">
/**
 * WNavigationRail — a vertical liquid-glass capsule on the leading edge (iOS 26 sidebar), built on
 * the glass tabs' system (§37 of liquid-glass.md).
 *
 *  - Two liquid glasses, exactly as WGlassTabs: the fixed panel (bezel 16, thickness 24, `tint`)
 *    holding the header (menu button, FAB), the destinations and the footer; the floating lens —
 *    at rest a soft pill marks the selection and the glass is invisible; selecting lifts the lens
 *    into clear glass, springs it across (stretching with its speed) and drops it.
 *  - `expanded`: the panel widens (88 → 224 px) and the destinations become inline rows. The panel
 *    widens first and the content follows after a slight delay; collapsing narrows the content
 *    first and closes the panel after a short delay (reduced motion applies both at once).
 *  - `curvature` shapes the lifted lens; `bubble` sizes it; `iconLayout` forces stacked/inline
 *    (default: stacked collapsed, inline expanded).
 *  - The lens is draggable between destinations (`draggable`, default on — taps always work).
 *  - Hover/press dim the destination's content (0.72/0.56, selected excluded); focus is an inset
 *    ring on the destination's own capsule; one roving tab stop, ↑/↓ (←/→ on a bar), Home/End.
 *  - `nav` landmark + `aria-current="page"`; destinations are buttons or links; badges per item.
 */
import { ref, watch } from 'vue'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'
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
    /** The panel glass's tint: `'light'` (default), `'dark'`, or `'none'` (clear). */
    tint?: 'light' | 'dark' | 'none'
    /** The lifted lens's shape (the glass tabs' `curvature`). */
    curvature?: GlassCurvature
    /** The lifted lens's size (the glass tabs' `bubble`). Default: `outset`. */
    bubble?: GlassBubble
    /** Force the destination layout; default stacked collapsed and inline expanded. */
    iconLayout?: NavIconLayout
    /** Let the selection lens be dragged between destinations (the glass tabs' prop, default on). Taps always work. */
    draggable?: boolean
  }>(),
  { label: 'Main', expanded: undefined, align: 'start', tint: 'light', curvature: 'convex', bubble: undefined, iconLayout: undefined, draggable: true },
)
const model = defineModel<string | number | null>({ default: null })
const emit = defineEmits<{ select: [item: NavItem]; reselect: [item: NavItem] }>()
defineSlots<{ header?: () => unknown; footer?: () => unknown; icon?: (p: { item: NavItem; active: boolean }) => unknown }>()

const reduced = useReducedMotion()
/* The panel and the content morph in TWO PHASES (§34): expanding runs the panel's width first and
   widens the content (inline rows) after a slight delay; collapsing narrows the content first and
   closes the panel after a short delay. `wide` drives the panel class, `inline` the destinations'
   layout. Reduced motion applies both at once. */
const wide = ref(props.expanded ?? false)
const inline_ = ref(props.expanded ?? false)
let phaseTimer: ReturnType<typeof setTimeout> | undefined
const EXPAND_CONTENT_DELAY = 260
const COLLAPSE_WIDTH_DELAY = 220
watch(
  () => props.expanded ?? false,
  (v) => {
    clearTimeout(phaseTimer)
    if (reduced.value || wide.value === v) {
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
    :class="['wk-nav-rail', `wk-nav-rail--${align}`, { 'wk-nav-rail--wide': wide, 'wk-nav-rail--expanded': inline_ }]"
  >
    <WNavCore
      v-model="model"
      variant="rail"
      class="wk-nav-rail__core"
      :class="{ 'wk-nav-rail__core--inline': inline_ }"
      :items="items"
      :tint="tint"
      :curvature="curvature"
      :bubble="bubble"
      :icon-layout="iconLayout ?? (inline_ ? 'inline' : 'stacked')"
      :draggable="draggable"
      @select="(item) => emit('select', item)"
      @reselect="(item) => emit('reselect', item)"
    >
      <template v-if="$slots.header" #before-list><div class="wk-glass-nav__header"><slot name="header" /></div></template>
      <template v-if="$slots.footer" #after-list><div class="wk-glass-nav__footer"><slot name="footer" /></div></template>
      <template v-if="$slots.icon" #item="p"><slot name="icon" v-bind="p" /></template>
    </WNavCore>
  </nav>
</template>
