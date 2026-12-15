<script setup lang="ts">
/**
 * WButton — the primary action primitive.
 *
 * - 6 variants × 6 colours × 5 sizes, round or square shape, icon-only mode
 * - Press feedback: spring scale + shape morph (corners tighten on press, M3 Expressive style)
 *   + touch-aware ripple. Hover state layer only on hover-capable devices (no sticky hover).
 * - Disabled uses `aria-disabled` so the control stays discoverable by keyboard/screen readers.
 * - Loading keeps the button width stable (no layout shift) and announces `aria-busy`.
 * - Small sizes get an invisible 48 px hit area (WCAG 2.5.8 target size).
 * - **Toggle buttons** (M3 Expressive): bind `v-model:selected` (or pass `selected`) and the button
 *   becomes a toggle with `aria-pressed`. Each variant has its own unselected / selected colours
 *   (filled: surface container → primary; tonal: secondary container → secondary; outlined:
 *   outline → inverse surface; elevated → primary; text: on-surface-variant → primary) and the
 *   shape morphs on selection (round → square, square → round).
 * - **In a toggle group**: give it a `value` inside a selectable `WButtonGroup` and the group owns
 *   its selected state (`v-model` on the group; single or multiple, `mandatory`, `max`).
 * - Icon buttons come in three widths (`width`: narrow / default / wide), as in M3.
 * - Full width: `block` always, `block="compact"` only in compact windows (below 600 px), where
 *   stacked full-width actions are easier to hit with a thumb.
 * - **Liquid Glass** (`glass`, or the site-wide `glass` setting): the surface becomes a glass layer
 *   behind the content. It composes with the variant: `filled` is tinted glass (iOS 26's prominent
 *   glass), `tonal` / `outlined` / `elevated` are clear glass. A `text` button has no surface and
 *   follows only its own `glass` prop. `variant="glass"` (clear glass) is kept as an alias. Inside
 *   another glass surface (a glass toolbar, card or dialog) the site-wide setting does not apply.
 * - Links: `href`, or `to` for client-side routing (NuxtLink / RouterLink when the app registers
 *   one, otherwise `<a href>` for a string `to`). A disabled link loses its target.
 */
import { computed, inject, onBeforeUnmount, ref, useAttrs } from 'vue'
import { useRipple } from '../../composables/useRipple.ts'
import { useGlass } from '../../composables/useGlass.ts'
import { useWaveKit, type GlassPreference } from '../../context.ts'
import WGlass from '../WGlass/WGlass.vue'
import { resolveRouterLink, type RouteTarget } from '../../utils/router-link.ts'
import { densityAttrs, type Density } from '../../utils/density.ts'
import WSpinner from '../WSpinner/WSpinner.vue'
import { BUTTON_GROUP_KEY } from '../WButtonGroup/context.ts'
import type { ButtonGroupValue } from '../WButtonGroup/types.ts'
import type { ButtonColor, ButtonSize, ButtonVariant } from './types.ts'

defineOptions({ name: 'WButton', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    variant?: ButtonVariant
    color?: ButtonColor
    size?: ButtonSize
    /** How much vertical bulk the button keeps: `default` (roomiest), `comfortable`, `compact` (densest). Unset inherits the nearest `[data-density]`. */
    density?: Density
    shape?: 'round' | 'square'
    /** Square/circular icon-only button. Requires `aria-label`. */
    icon?: boolean
    disabled?: boolean
    loading?: boolean
    /** Accessible text announced while loading. */
    loadingLabel?: string
    /** Full width: `true` always, `'compact'` only in compact windows (below 600 px). */
    block?: boolean | 'compact'
    ripple?: boolean
    /** Renders an `<a>` when set. */
    href?: string
    /** Router location: rendered with NuxtLink / RouterLink when the app has one, else `<a href>`. */
    to?: RouteTarget
    type?: 'button' | 'submit' | 'reset'
    as?: string
    /** Icon buttons only: M3 widths (0.8×, 1×, 1.3× the height). */
    width?: 'narrow' | 'default' | 'wide'
    /** Inside a selectable WButtonGroup: this button's value in the group's selection. */
    value?: ButtonGroupValue
    /**
     * Liquid Glass surface: `true` adaptive, `'dark'` (white text, for photos), `false` to opt out of
     * the site-wide setting. Unset follows the nearest provider (`text` buttons: only their own prop).
     */
    glass?: GlassPreference
  }>(),
  {
    variant: 'filled',
    color: 'primary',
    size: 'md',
    density: undefined,
    shape: 'round',
    loadingLabel: 'Loading',
    ripple: true,
    type: 'button',
    href: undefined,
    to: undefined,
    as: undefined,
    width: 'default',
    value: undefined,
    glass: undefined,
  },
)
/** Toggle state. `undefined` (the default) = a plain button; a boolean makes it a toggle button. */
// `undefined` (unbound) = a plain button, not a toggle. The cast keeps the emitted type `boolean`
// (`update:selected` never emits undefined) while the runtime default stays undefined.
const selected = defineModel<boolean>('selected', { default: undefined as unknown as boolean })
/** The toggle group this button belongs to (a selectable WButtonGroup, and a `value`). */
const group = inject(BUTTON_GROUP_KEY, null)
const grouped = computed(() => !!group?.selectable && props.value !== undefined)
const isToggle = computed(() => grouped.value || selected.value !== undefined)
const isSelected = computed(() => (grouped.value ? group!.isSelected(props.value!) : selected.value === true))

const emit = defineEmits<{ click: [event: MouseEvent] }>()
defineSlots<{ default?: () => unknown; leading?: () => unknown; trailing?: () => unknown }>()

const attrs = useAttrs()
const el = ref<HTMLElement | null>(null)
/** The root element, also when the root is a component (a router link): its `$el`. */
function setEl(r: unknown) {
  el.value = r && typeof r === 'object' && '$el' in r ? ((r as { $el: HTMLElement }).$el ?? null) : ((r as HTMLElement | null) ?? null)
}
const pressed = ref(false)
const inactive = computed(() => props.disabled || props.loading || (grouped.value && group!.disabled))
if (group) {
  const leave = group.register(() => props.value, () => el.value, () => inactive.value)
  onBeforeUnmount(leave)
}
const routerLink = resolveRouterLink()
/** A router link only while it can navigate; disabled, it falls back to a target-less `<a>`. */
const tag = computed(() => {
  if (props.as) return props.as
  if (props.to !== undefined && routerLink && !inactive.value) return routerLink
  // An object `to` needs a router to resolve it: without one there is no URL to link to.
  return props.href || typeof props.to === 'string' ? 'a' : 'button'
})
const a11y = computed(() => {
  if (tag.value === 'button') return { type: props.type }
  if (typeof tag.value !== 'string') return { to: props.to }
  if (tag.value === 'a') {
    const target = props.href ?? (typeof props.to === 'string' ? props.to : undefined)
    const href = inactive.value ? undefined : target
    // A disabled link has no href, so restore focusability and keep link semantics.
    return href ? { href } : { role: 'link', tabindex: 0 }
  }
  return { role: 'button', tabindex: 0 }
})

if (import.meta.env?.DEV && props.icon && !attrs['aria-label'] && !attrs['aria-labelledby']) {
  console.warn('[wavekit] <WButton icon> needs an aria-label so screen-reader users know what it does.')
}

useRipple(el, { disabled: () => !props.ripple || inactive.value, centered: () => props.icon })

function onClick(e: MouseEvent) {
  if (inactive.value) {
    e.preventDefault()
    e.stopImmediatePropagation()
    return
  }
  if (grouped.value) group!.toggle(props.value!, e)
  else if (isToggle.value) selected.value = !selected.value
  emit('click', e)
}
function press(on: boolean) {
  pressed.value = on && !inactive.value
}
function onKeyDown(e: KeyboardEvent) {
  if (e.key === ' ' || e.key === 'Enter') press(true)
  // Native <a> doesn't activate on Space; make link-buttons behave like buttons.
  if (e.key === ' ' && tag.value !== 'button') e.preventDefault()
}
function onKeyUp(e: KeyboardEvent) {
  press(false)
  if (e.key === ' ' && tag.value !== 'button' && !inactive.value) (e.currentTarget as HTMLElement).click()
}

const config = useWaveKit()
const inherited = useGlass(() => props.glass)
/** The glass tint, or null. `variant="glass"` is always glass (dark when the site's glass is dark). */
const glassTint = computed(() => {
  if (props.variant === 'glass') return props.glass === 'dark' || (props.glass !== 'light' && config.glass === 'dark') ? 'dark' : 'light'
  if (props.variant === 'text' && props.glass === undefined) return null
  return inherited.value
})
/** Thin glass, its bend kept in the rim (a third of the height) and clear of the label. */
const glassBezel = computed(() => ({ xs: 8, sm: 10, md: 12, lg: 14, xl: 16 })[props.size])

const spinnerSize = computed(() => ({ xs: 14, sm: 16, md: 18, lg: 20, xl: 24 })[props.size])
</script>

<template>
  <component
    :is="tag"
    :ref="setEl"
    v-bind="{ ...a11y, ...densityAttrs(density), ...attrs }"
    :class="[
      'wk-button',
      `wk-button--${variant}`,
      `wk-button--${color}`,
      `wk-button--${size}`,
      `wk-button--${shape}`,
      {
        'wk-button--icon': icon,
        [`wk-button--${width}`]: icon && width !== 'default',
        'wk-button--block': block === true,
        'wk-button--block-compact': block === 'compact',
        'wk-button--loading': loading,
        'wk-button--toggle': isToggle,
        'wk-button--selected': isSelected,
        'wk-button--glass': glassTint && variant !== 'glass',
        'wk-button--glass-dark': glassTint === 'dark',
      },
    ]"
    :value="value"
    :aria-pressed="isToggle ? String(isSelected) : (attrs['aria-pressed'] as string | undefined)"
    :aria-disabled="inactive ? 'true' : undefined"
    :aria-busy="loading ? 'true' : undefined"
    :data-pressed="pressed ? '' : undefined"
    @click="onClick"
    @pointerdown="press(true)"
    @pointerup="press(false)"
    @pointerleave="press(false)"
    @pointercancel="press(false)"
    @keydown="onKeyDown"
    @keyup="onKeyUp"
    @blur="press(false)"
  >
    <WGlass
      v-if="glassTint"
      as="span"
      class="wk-glass-layer wk-glass-layer--thin"
      radius="auto"
      :bezel="glassBezel"
      :thickness="glassBezel * 1.5"
      :blur="2"
      :specular="0.55"
      :tint="glassTint"
    />
    <span class="wk-button__content">
      <span v-if="$slots.leading" class="wk-button__icon"><slot name="leading" /></span>
      <span v-if="$slots.default" class="wk-button__label"><slot /></span>
      <span v-if="$slots.trailing" class="wk-button__icon"><slot name="trailing" /></span>
    </span>
    <Transition name="wk-button-spinner">
      <span v-if="loading" class="wk-button__spinner">
        <WSpinner :size="spinnerSize" :thickness="2.5" />
        <span class="wk-visually-hidden">{{ loadingLabel }}</span>
      </span>
    </Transition>
  </component>
</template>
