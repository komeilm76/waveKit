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
    <!-- labels-only-when-selected: the label fades up as its item becomes active (leaves at once) -->
    <Transition name="wk-nav-label">
      <span v-if="!inline && !hideLabel" class="wk-nav-item__label">{{ item.label }}</span>
    </Transition>
  </component>
</template>
