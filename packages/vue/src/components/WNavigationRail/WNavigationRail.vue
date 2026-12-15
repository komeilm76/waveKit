<script setup lang="ts">
/**
 * WNavigationRail — vertical navigation for medium+ windows. M3 Expressive rail:
 *
 *  - collapsed (80 px, icon + label below) or `expanded` (labels inline in full-width pills,
 *    the modern replacement for the standard drawer). Width morphs with a default spatial
 *    spring; labels cross-fade, so the toggle feels like one object changing shape.
 *  - `header` slot for a menu toggle and a FAB; `footer` for settings / account.
 *  - `nav` landmark, `aria-current="page"`.
 *  - **Liquid Glass** (`glass`, or the site-wide setting): the rail becomes a panel of regular glass
 *    inset from the edges, as an iPadOS sidebar; destinations scroll inside it when they overflow.
 */
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { provideGlassSurface, useGlass } from '../../composables/useGlass.ts'
import type { GlassPreference } from '../../context.ts'
import WGlass from '../WGlass/WGlass.vue'
import { useNavLens } from '../../composables/useNavLens.ts'
import WNavItem from '../WNavItem/WNavItem.vue'
import type { NavItem } from '../WNavItem/types.ts'

defineOptions({ name: 'WNavigationRail' })

const props = withDefaults(
  defineProps<{
    items: NavItem[]
    label?: string
    expanded?: boolean
    /** Vertical alignment of destinations. */
    align?: 'start' | 'center'
    /** Liquid Glass rail (`true` adaptive, `'dark'`); `false` opts out of the site-wide setting. */
    glass?: GlassPreference
    /** Let the selection bubble be dragged between destinations (the glass tabs' prop, default on). Taps always work. */
    draggable?: boolean
  }>(),
  { label: 'Main', align: 'start', glass: undefined, draggable: true },
)
const model = defineModel<string | number | null>({ default: null })
const emit = defineEmits<{ select: [item: NavItem]; reselect: [item: NavItem] }>()
defineSlots<{ header?: () => unknown; footer?: () => unknown; icon?: (p: { item: NavItem; active: boolean }) => unknown }>()

const glassTint = useGlass(() => props.glass)
/* The width and the content morph in TWO PHASES (§34, the user's choreography): expanding runs the
   panel's width first and widens the content (inline labels, full-width pills) after a slight
   delay; collapsing narrows the content first and closes the panel after a short delay. `wide`
   drives the panel's classes, `inline` the destinations' layout. Reduced motion skips the delays. */
const wide = ref(props.expanded ?? false)
const inline_ = ref(props.expanded ?? false)
let phaseTimer: ReturnType<typeof setTimeout> | undefined
const EXPAND_CONTENT_DELAY = 260
const COLLAPSE_WIDTH_DELAY = 220
watch(
  () => props.expanded ?? false,
  (v) => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (phaseTimer) {
      clearTimeout(phaseTimer)
      phaseTimer = undefined
    }
    /* ISOLATION (§35): the two-phase choreography is a liquid-glass motion — the default Material
       rail applies `--expanded` at once, exactly as it always has. */
    if (!glassTint.value || reduced || wide.value === v) {
      wide.value = v
      inline_.value = v
      return
    }
    if (v) {
      wide.value = true
      phaseTimer = setTimeout(() => {
        phaseTimer = undefined
        inline_.value = true
      }, EXPAND_CONTENT_DELAY)
    } else {
      inline_.value = false
      phaseTimer = setTimeout(() => {
        phaseTimer = undefined
        wide.value = false
      }, COLLAPSE_WIDTH_DELAY)
    }
  },
)
onBeforeUnmount(() => phaseTimer && clearTimeout(phaseTimer))
/* Glass turning off (a provider change) must leave no glass-only state behind. */
watch(glassTint, (g) => {
  if (!g) {
    const v = props.expanded ?? false
    wide.value = v
    inline_.value = v
  }
})
/* The travelling selection capsule (the glass tabs' lens, simplified): it springs between the
   destinations instead of fading in place. Selection travels on the tabs' gentle spring; expand
   and collapse ride the panel's own width spring as fluid CSS — `morph` targets the panel's
   spring so the capsule lands exactly with the panel (§32). */
const itemsEl = ref<HTMLElement | null>(null)
const { setLensEl, lensReady, measureLens } = useNavLens(itemsEl, glassTint, {
  draggable: () => props.draggable,
  // drag the bubble: the destination nearest the capsule at release wins
  onSelectIndex: (i) => {
    const it = props.items[i]
    if (it && !it.disabled) onSelect(it)
  },
})
watch([model, () => props.items.length], () => nextTick(measureLens))
watch([wide, inline_], () => nextTick(() => measureLens({ morph: true })))
provideGlassSurface(() => glassTint.value !== null)

function onSelect(item: NavItem) {
  if (model.value === item.value) emit('reselect', item)
  else {
    model.value = item.value
    emit('select', item)
  }
}
</script>

<template>
  <nav
    :aria-label="label"
    :class="[
      'wk-nav-rail',
      `wk-nav-rail--${align}`,
      {
        'wk-nav-rail--wide': wide,
        'wk-nav-rail--expanded': inline_,
        'wk-nav-rail--glass': glassTint,
        'wk-nav-rail--glass-dark': glassTint === 'dark',
        'wk-nav-rail--no-drag': glassTint && !props.draggable,
      },
    ]"
  >
    <!-- iOS 26 sidebar: *clear* glass — the content glows through with its own colour (the regular
         wash read as a milky slab over rich backdrops); legibility comes from the light frost and
         the bright rim, and the destinations carry their own tint when they need one. -->
    <WGlass
      v-if="glassTint"
      as="span"
      class="wk-glass-layer wk-glass-layer--clear"
      radius="auto"
      :bezel="16"
      :thickness="24"
      :blur="3"
      :specular="0.6"
      :tint="glassTint"
    />
    <div v-if="$slots.header" class="wk-nav-rail__header"><slot name="header" /></div>
    <div ref="itemsEl" class="wk-nav-rail__items">
      <!-- The selection capsule: a clear glass lens (bezel auto: it widens with the bigger expanded
           pill), its tint as a wash on the layer, no drop (it sits inside the panel's glass). -->
      <span v-if="glassTint" :ref="setLensEl" class="wk-nav-lens" :class="{ 'wk-nav-lens--ready': lensReady, 'wk-nav-lens--glassed': lensReady }" aria-hidden="true">
        <WGlass
          v-if="lensReady"
          as="span"
          class="wk-nav-lens__glass"
          radius="auto"
          :bezel="5"
          :thickness="12"
          :blur="0"
          :specular="0.35"
          :tint="glassTint === 'dark' ? 'dark' : 'light'"
        />
      </span>
      <WNavItem
        v-for="item in items"
        :key="item.value"
        :item="item"
        :layout="inline_ ? 'rail-expanded' : 'rail'"
        :active="model === item.value"
        :glass="!!glassTint"
        @select="onSelect"
      >
        <template v-if="$slots.icon" #icon="p"><slot name="icon" v-bind="p" /></template>
      </WNavItem>
    </div>
    <div v-if="$slots.footer" class="wk-nav-rail__footer"><slot name="footer" /></div>
  </nav>
</template>
