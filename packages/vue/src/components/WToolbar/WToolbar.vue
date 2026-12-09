<script setup lang="ts">
/**
 * WToolbar — M3 Expressive toolbar for the actions of the current page.
 *
 *  - `type="docked"`: spans the full width at the bottom of the window (it replaces the
 *    deprecated bottom app bar) — for global actions that stay the same across pages.
 *  - `type="floating"` (default): a capsule that floats above the content — for contextual
 *    actions. It can be `vertical` (larger windows) and paired with a FAB (`fab` slot).
 *  - `color`: `standard` (low emphasis, surface container) or `vibrant` (primary container — draws
 *    attention to the controls, e.g. while in an edit mode). Neutral icon/text buttons inside
 *    pick up the toolbar's content colour automatically.
 *  - `position="fixed"` pins it: docked to the bottom edge, floating to the bottom centre (or the
 *    inline-end edge when vertical), above the safe area. `hide-on-scroll` slides it away while
 *    the user reads and brings it back on scroll up.
 *  - WAI-ARIA toolbar pattern: one tab stop, arrow keys (RTL-aware), Home/End, disabled items are
 *    skipped, text fields keep their caret keys. The paired FAB is its own tab stop.
 *
 * Don't show a toolbar and a navigation bar at the same time (M3): use the navigation bar on
 * primary pages and a toolbar on pages with actions.
 */
import { computed, ref } from 'vue'
import { useRovingFocus } from '../../composables/useRovingFocus.ts'
import { useScrollBehavior, type ScrollTarget } from '../../composables/useScrollBehavior.ts'

defineOptions({ name: 'WToolbar' })

const props = withDefaults(
  defineProps<{
    type?: 'docked' | 'floating'
    color?: 'standard' | 'vibrant'
    /** Floating toolbars only (a docked toolbar is always horizontal). */
    orientation?: 'horizontal' | 'vertical'
    position?: 'static' | 'fixed'
    hideOnScroll?: boolean
    scrollTarget?: ScrollTarget
    /** Accessible name — a toolbar should always have one. */
    label?: string
  }>(),
  { type: 'floating', color: 'standard', orientation: 'horizontal', position: 'static', scrollTarget: undefined, label: undefined },
)
defineSlots<{ default?: () => unknown; fab?: () => unknown }>()

const bar = ref<HTMLElement | null>(null)
const axis = computed(() => (props.type === 'docked' ? 'horizontal' : props.orientation))
const { sync, onKeydown, onFocusIn } = useRovingFocus(bar, { orientation: axis, exclude: '.wk-toolbar__nested' })
const scroll = useScrollBehavior(() => props.scrollTarget)
const hidden = computed(() => props.hideOnScroll && scroll.value.hidden)
defineExpose({ sync })
</script>

<template>
  <div
    :class="[
      'wk-toolbar',
      `wk-toolbar--${type}`,
      `wk-toolbar--${color}`,
      `wk-toolbar--${axis}`,
      `wk-toolbar--${position}`,
      { 'wk-toolbar--hidden': hidden, 'wk-toolbar--with-fab': $slots.fab },
    ]"
  >
    <div
      ref="bar"
      role="toolbar"
      class="wk-toolbar__bar"
      :aria-orientation="axis"
      :aria-label="label"
      @keydown="onKeydown"
      @focusin="onFocusIn"
    >
      <slot />
    </div>
    <div v-if="$slots.fab" class="wk-toolbar__fab"><slot name="fab" /></div>
  </div>
</template>
