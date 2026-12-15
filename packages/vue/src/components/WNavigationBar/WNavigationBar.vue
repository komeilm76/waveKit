<script setup lang="ts">
/**
 * WNavigationBar — bottom navigation for compact windows (3–5 destinations).
 *
 *  - `nav` landmark + `aria-current="page"`; destinations are buttons or links.
 *  - Active pill grows from the centre; icons switch outlined → filled; badges per item.
 *  - Sits above the home indicator (`safe-area-inset-bottom`).
 *  - `hideOnScroll`: slides down while reading, returns on scroll up — never flickers.
 *  - Re-selecting the active destination emits `reselect` (convention: scroll to top).
 *  - **Liquid Glass** (`glass`, or the site-wide setting): the bar becomes a capsule of regular glass
 *    floating above the bottom edge, as a tab bar does; destinations keep the M3 pill.
 */
import { computed, nextTick, ref, watch } from 'vue'
import { useScrollBehavior, type ScrollTarget } from '../../composables/useScrollBehavior.ts'
import { provideGlassSurface, useGlass } from '../../composables/useGlass.ts'
import type { GlassPreference } from '../../context.ts'
import WGlass from '../WGlass/WGlass.vue'
import { useNavLens } from '../../composables/useNavLens.ts'
import WNavItem from '../WNavItem/WNavItem.vue'
import type { NavItem } from '../WNavItem/types.ts'

defineOptions({ name: 'WNavigationBar' })

const props = withDefaults(
  defineProps<{
    items: NavItem[]
    label?: string
    /** `always` (M3 default) or `selected` (labels only on the active item). */
    labels?: 'always' | 'selected'
    hideOnScroll?: boolean
    scrollTarget?: ScrollTarget
    position?: 'fixed' | 'static'
    /** Liquid Glass bar (`true` adaptive, `'dark'`); `false` opts out of the site-wide setting. */
    glass?: GlassPreference
    /** Let the selection bubble be dragged between destinations (the glass tabs' prop, default on). Taps always work. */
    draggable?: boolean
  }>(),
  { label: 'Main', labels: 'always', scrollTarget: undefined, position: 'fixed', glass: undefined, draggable: true },
)
const model = defineModel<string | number | null>({ default: null })
const emit = defineEmits<{ select: [item: NavItem]; reselect: [item: NavItem] }>()
defineSlots<{ icon?: (p: { item: NavItem; active: boolean }) => unknown }>()

const scroll = useScrollBehavior(() => props.scrollTarget)
const hidden = computed(() => props.hideOnScroll && scroll.value.hidden)
const glassTint = useGlass(() => props.glass)
/* The travelling selection capsule (the glass tabs' lens, simplified): it springs between the
   destinations instead of fading in place. A bar never morphs, so the capsule travels on x and
   carries its measured size (equal-flex destinations, `fluid: false`). */
const navEl = ref<HTMLElement | null>(null)
const { setLensEl, lensStyle, lensReady, measureLens } = useNavLens(navEl, glassTint, {
  axis: 'x',
  fluid: false,
  draggable: () => props.draggable,
  // drag the bubble: the destination nearest the capsule at release wins
  onSelectIndex: (i) => {
    const it = props.items[i]
    if (it && !it.disabled) onSelect(it)
  },
})
watch([model, () => props.items.length, () => props.labels], () => nextTick(measureLens))
provideGlassSurface(() => glassTint.value !== null)

/* Pressing the bar flexes it (the glass tabs' frame swell, a touch press only — a mouse press
   stays a plain click, as in the tabs). */
const pressed = ref(false)
function onPressDown(e: PointerEvent) {
  if (e.pointerType !== 'mouse' && glassTint.value) pressed.value = true
}
function onPressEnd() {
  pressed.value = false
}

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
    ref="navEl"
    :aria-label="label"
    :class="[
      'wk-nav-bar',
      `wk-nav-bar--${position}`,
      {
        'wk-nav-bar--hidden': hidden,
        'wk-nav-bar--glass': glassTint,
        'wk-nav-bar--glass-dark': glassTint === 'dark',
        'wk-nav-bar--pressed': pressed,
        'wk-nav-bar--no-drag': glassTint && !props.draggable,
      },
    ]"
    @pointerdown="onPressDown"
    @pointerup="onPressEnd"
    @pointercancel="onPressEnd"
  >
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
    <!-- The selection capsule: a clear glass lens, its tint as a wash on the layer, no drop. -->
    <span v-if="glassTint" :ref="setLensEl" class="wk-nav-lens" :class="{ 'wk-nav-lens--ready': lensReady, 'wk-nav-lens--glassed': lensReady }" :style="lensStyle" aria-hidden="true">
      <WGlass
        v-if="lensReady"
        as="span"
        class="wk-nav-lens__glass"
        radius="auto"
        bezel="auto"
        :thickness="14"
        :blur="0"
        :specular="0.35"
        :tint="glassTint === 'dark' ? 'dark' : 'light'"
      />
    </span>
    <WNavItem
      v-for="item in items"
      :key="item.value"
      :item="item"
      layout="bar"
      :active="model === item.value"
      :glass="!!glassTint"
      :hide-label="labels === 'selected' && model !== item.value"
      @select="onSelect"
    >
      <template v-if="$slots.icon" #icon="p"><slot name="icon" v-bind="p" /></template>
    </WNavItem>
  </nav>
</template>
