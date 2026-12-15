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
 *  - A hidden label (bar `labels="selected"`) stays in the accessible name as visually hidden text,
 *    not as `aria-label`, which would replace the whole content and drop the badge's
 *    "3 unread messages".
 *  - `href` renders a link; `to` a NuxtLink / RouterLink (or `<a href>` without a router). A link
 *    opened elsewhere (Ctrl/⌘/Shift/Alt-click: new tab, window, download) is not a selection.
 *
 * Kept internal on purpose (decided December 2026): the containers own selection, `layout`,
 * labels-on-select and closing a modal drawer; `to` and drawer `sections` cover what a public
 * item was wanted for. See docs/Knowledge/navigation-lists-and-actions.md.
 */
import { computed, ref } from 'vue'
import { resolveRouterLink } from '../../utils/router-link.ts'
import { useRipple } from '../../composables/useRipple.ts'
import WBadge from '../WBadge/WBadge.vue'
import type { NavItem, NavItemLayout } from './types.ts'

defineOptions({ name: 'WNavItem' })

const props = defineProps<{ item: NavItem; active: boolean; layout: NavItemLayout; hideLabel?: boolean; /** On a glass bar/rail/drawer: no Material ripple (the iOS press is the white wash). */ glass?: boolean }>()
const emit = defineEmits<{ select: [item: NavItem, e: MouseEvent] }>()
defineSlots<{ icon?: (p: { item: NavItem; active: boolean }) => unknown }>()

const indicator = ref<HTMLElement | null>(null)
useRipple(indicator, { disabled: () => Boolean(props.item.disabled) || !!props.glass })

const badgeContent = computed(() => (typeof props.item.badge === 'boolean' ? undefined : props.item.badge))
const inline = computed(() => props.layout === 'rail-expanded' || props.layout === 'drawer')

const routerLink = resolveRouterLink()
/** A disabled destination is a focusable `aria-disabled` button, never a link. */
const tag = computed(() => {
  const { href, to, disabled } = props.item
  if (disabled) return 'button'
  if (to && routerLink) return routerLink
  return href || typeof to === 'string' ? 'a' : 'button'
})
const linkAttrs = computed(() => {
  const { href, to } = props.item
  if (tag.value === 'button') return { type: 'button' }
  if (tag.value !== 'a') return { to }
  return { href: href ?? (to as string) }
})

function onClick(e: MouseEvent) {
  if (props.item.disabled) {
    e.preventDefault()
    return
  }
  // Opened in another tab / window (or downloaded): this page's destination does not change.
  if (tag.value !== 'button' && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)) return
  emit('select', props.item, e)
}
</script>

<template>
  <component
    :is="tag"
    v-bind="linkAttrs"
    :class="['wk-nav-item', `wk-nav-item--${layout}`, { 'wk-nav-item--active': active, 'wk-nav-item--inline': inline }]"
    :aria-current="active ? 'page' : undefined"
    :aria-disabled="item.disabled ? 'true' : undefined"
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
      <!-- The inline label cross-fades in at the glass content phase (§34); the default Material
           rail swaps it instantly (no `wk-nav-none` styles exist, so no animation runs). -->
      <Transition :name="glass ? 'wk-nav-label' : 'wk-nav-none'">
        <span v-if="inline" class="wk-nav-item__label">{{ item.label }}</span>
      </Transition>
    </span>
    <!-- labels-only-when-selected: the label fades up as its item becomes active (leaves at once) -->
    <Transition name="wk-nav-label">
      <span v-if="!inline && !hideLabel" class="wk-nav-item__label">{{ item.label }}</span>
    </Transition>
    <span v-if="!inline && hideLabel" class="wk-visually-hidden">{{ item.label }}</span>
  </component>
</template>
