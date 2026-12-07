<script setup lang="ts">
/**
 * Internal: one destination in WNavigationBar / WNavigationRail / WNavigationDrawer, so all
 * three share identical semantics, states and motion.
 *
 *  - `aria-current="page"` marks the active destination (works for links and buttons).
 *  - Active indicator pill grows from the centre with a fast spatial spring
 *    (bar / rail: icon pill; expanded rail / drawer: full-width pill).
 *  - Icon swaps outlined → filled when active; the label weight increases.
 *  - Press: state layer + ripple confined to the indicator, like M3.
 */
import { computed, ref } from 'vue'
import { useRipple } from '../../composables/useRipple.ts'
import WBadge from '../WBadge/WBadge.vue'
import type { NavItem, NavItemLayout } from './types.ts'

defineOptions({ name: 'WNavItem' })

const props = defineProps<{ item: NavItem; active: boolean; layout: NavItemLayout; hideLabel?: boolean }>()
const emit = defineEmits<{ select: [item: NavItem, e: MouseEvent] }>()
defineSlots<{ icon?: (p: { item: NavItem; active: boolean }) => unknown }>()

const indicator = ref<HTMLElement | null>(null)
useRipple(indicator, { disabled: () => Boolean(props.item.disabled) })

const badgeContent = computed(() => (typeof props.item.badge === 'boolean' ? undefined : props.item.badge))
const inline = computed(() => props.layout === 'rail-expanded' || props.layout === 'drawer')

function onClick(e: MouseEvent) {
  if (props.item.disabled) {
    e.preventDefault()
    return
  }
  emit('select', props.item, e)
}
</script>

<template>
  <component
    :is="item.href && !item.disabled ? 'a' : 'button'"
    :href="item.href && !item.disabled ? item.href : undefined"
    :type="item.href ? undefined : 'button'"
    :class="['wk-nav-item', `wk-nav-item--${layout}`, { 'wk-nav-item--active': active, 'wk-nav-item--inline': inline }]"
    :aria-current="active ? 'page' : undefined"
    :aria-disabled="item.disabled ? 'true' : undefined"
    :aria-label="hideLabel ? item.label : undefined"
    @click="onClick"
  >
    <span ref="indicator" class="wk-nav-item__indicator">
      <WBadge
        class="wk-nav-item__icon"
        :dot="item.badge === true"
        :content="badgeContent"
        :hidden="item.badge === undefined || item.badge === false"
        :label="item.badgeLabel"
      >
        <slot name="icon" :item="item" :active="active">
          <span v-if="item.icon" class="wk-nav-item__svg" aria-hidden="true" v-html="active && item.activeIcon ? item.activeIcon : item.icon" />
        </slot>
      </WBadge>
      <span v-if="inline" class="wk-nav-item__label">{{ item.label }}</span>
    </span>
    <span v-if="!inline && !hideLabel" class="wk-nav-item__label">{{ item.label }}</span>
  </component>
</template>

<style>
@layer wavekit.components {
  .wk-nav-item {
    --_ind-w: 56px;
    --_ind-h: 32px;
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    min-inline-size: 48px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--wk-color-on-surface-variant);
    font: inherit;
    font-family: var(--wk-font-sans);
    font-size: var(--wk-type-label-md-size);
    font-weight: 500;
    letter-spacing: var(--wk-type-label-md-tracking);
    text-decoration: none;
    cursor: pointer;
    outline: none;
    -webkit-tap-highlight-color: transparent;
    user-select: none;
  }
  .wk-nav-item--bar { flex: 1; justify-content: center; padding-block: 12px 16px; --_ind-w: 64px; }
  .wk-nav-item--rail { padding-block: 4px 8px; inline-size: 80px; }
  .wk-nav-item__indicator {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    inline-size: var(--_ind-w);
    block-size: var(--_ind-h);
    border-radius: var(--wk-radius-full);
    overflow: hidden;
    isolation: isolate;
  }
  /* Active pill (separate layer so it can scale without affecting the icon). */
  .wk-nav-item__indicator::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    border-radius: inherit;
    background-color: var(--wk-color-secondary-container);
    transform: scaleX(0.3);
    opacity: 0;
    transition:
      transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial),
      opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  .wk-nav-item--active .wk-nav-item__indicator::before { transform: none; opacity: 1; }
  /* State layer */
  .wk-nav-item__indicator::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background-color: currentColor;
    opacity: 0;
    transition: opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  @media (hover: hover) { .wk-nav-item:not([aria-disabled='true']):hover .wk-nav-item__indicator::after { opacity: var(--wk-state-hover); } }
  .wk-nav-item:active .wk-nav-item__indicator::after { opacity: var(--wk-state-pressed); }
  .wk-nav-item:focus-visible .wk-nav-item__indicator { outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color); outline-offset: 2px; }
  .wk-nav-item--active { color: var(--wk-color-on-surface); }
  .wk-nav-item--active .wk-nav-item__icon { color: var(--wk-color-on-secondary-container); }
  .wk-nav-item--active .wk-nav-item__label { font-weight: 700; }
  .wk-nav-item__svg { display: inline-flex; inline-size: 24px; block-size: 24px; }
  .wk-nav-item__svg > svg { inline-size: 100%; block-size: 100%; fill: currentColor; }
  .wk-nav-item[aria-disabled='true'] { opacity: 0.38; cursor: not-allowed; }
  .wk-nav-item__label { white-space: nowrap; transition: font-weight var(--wk-duration-short2) linear; }

  /* Inline layouts: expanded rail and drawer — one full-width pill with icon + label. */
  .wk-nav-item--inline { flex-direction: row; align-items: stretch; inline-size: 100%; }
  .wk-nav-item--inline .wk-nav-item__indicator {
    justify-content: flex-start;
    inline-size: 100%;
    block-size: 56px;
    padding-inline: 16px 24px;
    font-size: var(--wk-type-label-lg-size);
  }
  .wk-nav-item--inline .wk-nav-item__indicator::before { transform: scaleX(0.6); transform-origin: left center; }
  .wk-nav-item--inline:dir(rtl) .wk-nav-item__indicator::before { transform-origin: right center; }
  .wk-nav-item--inline.wk-nav-item--active .wk-nav-item__indicator::before { transform: none; }
  .wk-nav-item--inline .wk-nav-item__label { flex: 1; text-align: start; overflow: hidden; text-overflow: ellipsis; }
  .wk-nav-item--inline.wk-nav-item--active { color: var(--wk-color-on-secondary-container); }
}
</style>
