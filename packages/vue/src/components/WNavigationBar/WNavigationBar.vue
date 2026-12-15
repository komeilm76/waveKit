<script setup lang="ts">
/**
 * WNavigationBar — bottom navigation for compact windows (3–5 destinations), **liquid glass**:
 * a floating capsule of regular glass above the bottom edge (as a tab bar), built on the glass
 * tabs' system (§37 of liquid-glass.md).
 *
 *  - `nav` landmark + `aria-current="page"`; destinations are buttons or links.
 *  - Two liquid glasses, exactly as WGlassTabs: the fixed panel (bezel 16, thickness 24, `tint`)
 *    and the floating lens — at rest a soft pill marks the selection and the glass is invisible;
 *    selecting lifts the lens into clear glass, springs it across (stretching with its speed) and
 *    drops it; the destination under the lens magnifies and tints inside the glass.
 *  - `curvature` shapes the lifted lens (`convex` dome, `concave` dish, `lip`, `saddle`,
 *    `saddle-inverse`); `bubble` sizes it (`inset`/`onset`/`outset`, default `outset`).
 *  - Hover dims a destination's content (0.72), press a step further (0.56, the selected one
 *    excluded); focus is an inset ring on the destination's own capsule; disabled is dimmed.
 *  - Pressing the bar flexes it (1.04), lens and all; the lens is draggable between destinations
 *    (`draggable`, default on — taps always work).
 *  - One roving tab stop; ←/→ (mirrored in RTL), Home/End move and select.
 *  - Sits above the home indicator (`safe-area-inset-bottom`). `hideOnScroll`: slides down while
 *    reading, returns on scroll up — never flickers.
 *  - Re-selecting the active destination emits `reselect` (convention: scroll to top).
 *  - Until mounted (SSR, no JS) the selected destination is simply tinted — no layout shift.
 */
import { computed, watch } from 'vue'
import { useScrollBehavior, type ScrollTarget } from '../../composables/useScrollBehavior.ts'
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
    /** The panel glass's tint: `'light'` (default), `'dark'`, or `'none'` (clear). */
    tint?: 'light' | 'dark' | 'none'
    /** The lifted lens's shape (the glass tabs' `curvature`). */
    curvature?: GlassCurvature
    /** The lifted lens's size (the glass tabs' `bubble`). Default: `outset`. */
    bubble?: GlassBubble
    /** `stacked`: icon above the label (a tab bar). `inline`: one row. Default: `stacked`. */
    iconLayout?: NavIconLayout
    /** Where the bar sits: `center` (default, as a tab bar), `start`, or `stretch` (full width, equal destinations). */
    align?: 'start' | 'center' | 'stretch'
    /** Let the selection lens be dragged between destinations (the glass tabs' prop, default on). Taps always work. */
    draggable?: boolean
  }>(),
  { label: 'Main', hideOnScroll: false, scrollTarget: undefined, position: 'fixed', tint: 'light', curvature: 'convex', bubble: undefined, iconLayout: undefined, align: 'center', draggable: true },
)
const model = defineModel<string | number | null>({ default: null })
const emit = defineEmits<{ select: [item: NavItem]; reselect: [item: NavItem] }>()
defineSlots<{ icon?: (p: { item: NavItem; active: boolean }) => unknown }>()

const scroll = useScrollBehavior(() => props.scrollTarget)
const hidden = computed(() => props.hideOnScroll && scroll.value.hidden)
// A unbound model selects the first enabled destination inside the core; mirror it here so the
// container can read the effective selection.
watch(model, () => undefined, { immediate: true })
</script>

<template>
  <nav :aria-label="label" :class="['wk-nav-bar', `wk-nav-bar--${position}`, { 'wk-nav-bar--hidden': hidden }]">
    <WNavCore
      v-model="model"
      variant="bar"
      :items="items"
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
