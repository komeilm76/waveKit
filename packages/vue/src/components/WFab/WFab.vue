<script setup lang="ts">
/**
 * WFab — floating action button (M3 Expressive sizes: 56 / 80 / 96 px) and extended FAB.
 *
 *  - `label` makes it an **extended FAB**; `extended=false` (or `collapseOnScroll`) folds the
 *    label away. The width animates with a grid `0fr → 1fr` track on a spatial spring, so
 *    the icon stays put and the label *unrolls* — no measuring, no layout jank.
 *  - `visible` toggles with a scale + rotate spring (enter) / quick accelerate (exit).
 *  - Press: corners tighten and it settles slightly (lowered elevation), ripple from the
 *    touch point; hover raises it on hover-capable devices only.
 *  - `fixed`: bottom-end corner, clear of the home indicator (`safe-area-inset-*`) and of a
 *    bottom navigation bar via `--wk-fab-offset`.
 *  - Collapsed extended FABs keep the label as the accessible name.
 */
import { computed, ref, useAttrs } from 'vue'
import { useRipple } from '../../composables/useRipple.ts'
import { useScrollBehavior, type ScrollTarget } from '../../composables/useScrollBehavior.ts'

defineOptions({ name: 'WFab', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    /** SVG markup for the icon (trusted strings only); or use the `icon` slot. */
    icon?: string
    size?: 'sm' | 'md' | 'lg' | 'xl'
    color?: 'primary-container' | 'secondary-container' | 'tertiary-container' | 'primary' | 'secondary' | 'tertiary' | 'surface'
    /** Extended FAB shows its label (default true when a label is given). */
    extended?: boolean
    /** Collapse the extended FAB to an icon while scrolling down. */
    collapseOnScroll?: boolean
    scrollTarget?: ScrollTarget
    visible?: boolean
    fixed?: boolean
    /** Flat (no shadow) — e.g. when placed on a surface like a rail. */
    lowered?: boolean
    disabled?: boolean
    href?: string
  }>(),
  {
    label: undefined,
    icon: undefined,
    size: 'md',
    color: 'primary-container',
    extended: true,
    scrollTarget: undefined,
    visible: true,
    href: undefined,
  },
)
const emit = defineEmits<{ click: [e: MouseEvent] }>()
defineSlots<{ icon?: () => unknown }>()

const attrs = useAttrs()
const el = ref<HTMLElement | null>(null)
const pressed = ref(false)
useRipple(el, { disabled: () => Boolean(props.disabled) })
const scroll = props.collapseOnScroll ? useScrollBehavior(() => props.scrollTarget) : null
const showLabel = computed(() => Boolean(props.label) && props.extended && !(scroll?.value.hidden ?? false))
// A collapsed extended FAB keeps its label as the accessible name; otherwise pass through.
const ariaLabel = computed(() => (props.label && !showLabel.value ? props.label : (attrs['aria-label'] as string | undefined)))

function onClick(e: MouseEvent) {
  if (props.disabled) {
    e.preventDefault()
    return
  }
  emit('click', e)
}
</script>

<template>
  <Transition name="wk-fab">
    <component
      :is="href && !disabled ? 'a' : 'button'"
      v-if="visible"
      ref="el"
      v-bind="$attrs"
      :href="href && !disabled ? href : undefined"
      :type="href ? undefined : 'button'"
      :class="[
        'wk-fab',
        `wk-fab--${size}`,
        `wk-fab--${color}`,
        { 'wk-fab--extended': label, 'wk-fab--collapsed': label && !showLabel, 'wk-fab--fixed': fixed, 'wk-fab--lowered': lowered },
      ]"
      :aria-label="ariaLabel"
      :aria-disabled="disabled ? 'true' : undefined"
      :data-pressed="pressed ? '' : undefined"
      @click="onClick"
      @pointerdown="pressed = !disabled"
      @pointerup="pressed = false"
      @pointerleave="pressed = false"
      @pointercancel="pressed = false"
    >
      <span class="wk-fab__icon" aria-hidden="true">
        <slot name="icon"><span v-if="icon" class="wk-fab__svg" v-html="icon" /></slot>
      </span>
      <span v-if="label" class="wk-fab__label-track" :aria-hidden="showLabel ? undefined : 'true'">
        <span class="wk-fab__label">{{ label }}</span>
      </span>
    </component>
  </Transition>
</template>
