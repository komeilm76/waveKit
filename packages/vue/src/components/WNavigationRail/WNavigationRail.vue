<script setup lang="ts">
/**
 * WNavigationRail — vertical navigation for medium+ windows. M3 Expressive rail:
 *
 *  - collapsed (80 px, icon + label below) or `expanded` (labels inline in full-width pills,
 *    the modern replacement for the standard drawer). Width morphs with a default spatial
 *    spring; labels cross-fade, so the toggle feels like one object changing shape.
 *  - `header` slot for a menu toggle and a FAB; `footer` for settings / account.
 *  - `nav` landmark, `aria-current="page"`.
 */
import WNavItem from '../WNavItem/WNavItem.vue'
import type { NavItem } from '../WNavItem/types.ts'

defineOptions({ name: 'WNavigationRail' })

withDefaults(
  defineProps<{
    items: NavItem[]
    label?: string
    expanded?: boolean
    /** Vertical alignment of destinations. */
    align?: 'start' | 'center'
  }>(),
  { label: 'Main', align: 'start' },
)
const model = defineModel<string | number | null>({ default: null })
const emit = defineEmits<{ select: [item: NavItem]; reselect: [item: NavItem] }>()
defineSlots<{ header?: () => unknown; footer?: () => unknown; icon?: (p: { item: NavItem; active: boolean }) => unknown }>()

function onSelect(item: NavItem) {
  if (model.value === item.value) emit('reselect', item)
  else {
    model.value = item.value
    emit('select', item)
  }
}
</script>

<template>
  <nav :aria-label="label" :class="['wk-nav-rail', `wk-nav-rail--${align}`, { 'wk-nav-rail--expanded': expanded }]">
    <div v-if="$slots.header" class="wk-nav-rail__header"><slot name="header" /></div>
    <div class="wk-nav-rail__items">
      <WNavItem
        v-for="item in items"
        :key="item.value"
        :item="item"
        :layout="expanded ? 'rail-expanded' : 'rail'"
        :active="model === item.value"
        @select="onSelect"
      >
        <template v-if="$slots.icon" #icon="p"><slot name="icon" v-bind="p" /></template>
      </WNavItem>
    </div>
    <div v-if="$slots.footer" class="wk-nav-rail__footer"><slot name="footer" /></div>
  </nav>
</template>

<style>
@layer wavekit.components {
  .wk-nav-rail {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    inline-size: 96px;
    block-size: 100%;
    padding-block: 12px max(12px, env(safe-area-inset-bottom, 0px));
    padding-inline-start: env(safe-area-inset-left, 0px);
    background-color: var(--wk-color-surface);
    overflow: hidden auto;
    transition: inline-size var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial);
  }
  .wk-nav-rail--expanded { inline-size: 240px; align-items: stretch; padding-inline: 12px; }
  .wk-nav-rail__header { display: flex; flex-direction: column; align-items: center; gap: 8px; padding-block-end: 16px; }
  .wk-nav-rail--expanded .wk-nav-rail__header { align-items: flex-start; padding-inline-start: 8px; }
  .wk-nav-rail__items { display: flex; flex-direction: column; align-items: center; gap: 4px; inline-size: 100%; }
  .wk-nav-rail--center .wk-nav-rail__items { margin-block: auto; }
  .wk-nav-rail__footer { margin-block-start: auto; display: flex; flex-direction: column; align-items: center; }
  .wk-nav-rail--expanded .wk-nav-item__label { animation: wk-nav-rail-label var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects); }
  @keyframes wk-nav-rail-label { from { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .wk-nav-rail { transition: none; } }
  [data-wk-reduced-motion='true'] .wk-nav-rail { transition: none; }
}
</style>
