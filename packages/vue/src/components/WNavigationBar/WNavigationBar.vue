<script setup lang="ts">
/**
 * WNavigationBar — bottom navigation for compact windows (3–5 destinations).
 *
 *  - `nav` landmark + `aria-current="page"`; destinations are buttons or links.
 *  - Active pill grows from the centre; icons switch outlined → filled; badges per item.
 *  - Sits above the home indicator (`safe-area-inset-bottom`).
 *  - `hideOnScroll`: slides down while reading, returns on scroll up — never flickers.
 *  - Re-selecting the active destination emits `reselect` (convention: scroll to top).
 */
import { computed } from 'vue'
import { useScrollBehavior, type ScrollTarget } from '../../composables/useScrollBehavior.ts'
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
  }>(),
  { label: 'Main', labels: 'always', scrollTarget: undefined, position: 'fixed' },
)
const model = defineModel<string | number | null>({ default: null })
const emit = defineEmits<{ select: [item: NavItem]; reselect: [item: NavItem] }>()
defineSlots<{ icon?: (p: { item: NavItem; active: boolean }) => unknown }>()

const scroll = useScrollBehavior(() => props.scrollTarget)
const hidden = computed(() => props.hideOnScroll && scroll.value.hidden)

function onSelect(item: NavItem) {
  if (model.value === item.value) emit('reselect', item)
  else {
    model.value = item.value
    emit('select', item)
  }
}
</script>

<template>
  <nav :aria-label="label" :class="['wk-nav-bar', `wk-nav-bar--${position}`, { 'wk-nav-bar--hidden': hidden }]">
    <WNavItem
      v-for="item in items"
      :key="item.value"
      :item="item"
      layout="bar"
      :active="model === item.value"
      :hide-label="labels === 'selected' && model !== item.value"
      @select="onSelect"
    >
      <template v-if="$slots.icon" #icon="p"><slot name="icon" v-bind="p" /></template>
    </WNavItem>
  </nav>
</template>

<style>
@layer wavekit.components {
  .wk-nav-bar {
    z-index: var(--wk-z-sticky);
    box-sizing: border-box;
    display: flex;
    justify-content: center;
    gap: 8px;
    inline-size: 100%;
    min-block-size: 80px;
    padding-inline: 8px;
    padding-block-end: env(safe-area-inset-bottom, 0px);
    background-color: var(--wk-color-surface-container);
    transition: transform var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial);
  }
  .wk-nav-bar--fixed { position: fixed; inset-inline: 0; inset-block-end: 0; }
  .wk-nav-bar--hidden { transform: translate3d(0, 100%, 0); }
  .wk-nav-bar > .wk-nav-item { max-inline-size: 168px; }
  @media (prefers-reduced-motion: reduce) { .wk-nav-bar { transition: none; } }
  [data-wk-reduced-motion='true'] .wk-nav-bar { transition: none; }
}
</style>
