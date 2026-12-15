<script setup lang="ts">
/**
 * WChip — M3 chip in four flavours:
 *  - `assist`     (default) a button for a contextual action ("Add to calendar")
 *  - `filter`     a toggle: `aria-pressed`, check mark that grows in with a spatial spring,
 *                 width change animated so neighbours slide instead of jumping
 *  - `input`      a piece of user input ("john@doe.com") with a remove button; Backspace /
 *                 Delete on the focused chip removes it (like editing text); focus then moves to
 *                 the previous chip (Backspace) or the next one (Delete / the remove button)
 *  - `suggestion` a quick reply / suggested query
 *
 * Inside WChipGroup, filter chips are driven by the group's v-model via `value`.
 *
 * Sizes `xs`–`xl` (24 / 28 / 32 / 40 / 48 px; `md` is M3's 32 px chip) scale the icons, avatar,
 * padding and type; the 48 px touch target stays. `color` tints the chip for tags and statuses
 * (selected: the colour's container). Links: `href`, or `to` for client-side routing.
 *
 * **Liquid Glass** (`glass`, the chip group's `glass`, or the site-wide setting): the chip becomes
 * thin clear glass, its shape kept. Selected chips are tinted glass (the selected container,
 * see-through), coloured chips carry a light tint of their colour, and an unselected coloured
 * filter chip keeps its coloured outline. Disabled glass stays glass (dimmed), untinted.
 */
import { computed, inject, nextTick, onUnmounted, ref } from 'vue'
import type { GlassPreference } from '@wavekit/core'
import { useGlass } from '../../composables/useGlass.ts'
import { useRipple } from '../../composables/useRipple.ts'
import { resolveRouterLink, type RouteTarget } from '../../utils/router-link.ts'
import WGlass from '../WGlass/WGlass.vue'
import WSpinner from '../WSpinner/WSpinner.vue'
import { CHIP_GROUP_KEY, type ChipSize, type ChipValue } from '../WChipGroup/context.ts'
import { densityAttrs, type Density } from '../../utils/density.ts'

// class/style go on the root; everything else (aria-label, data-*, listeners) on the action element.
defineOptions({ name: 'WChip', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    variant?: 'assist' | 'filter' | 'input' | 'suggestion'
    label?: string
    value?: ChipValue
    elevated?: boolean
    disabled?: boolean
    /** Busy: the label dims away, a spinner fills in place, `aria-busy`; clicks are inert. */
    loading?: boolean
    /** Accessible text announced while loading. */
    loadingLabel?: string
    /** Accessible label of the remove button (input chips). */
    removeLabel?: string
    href?: string
    /** Router location: rendered with NuxtLink / RouterLink when the app has one, else `<a href>`. */
    to?: RouteTarget
    /** 24 / 28 / 32 / 40 / 48 px. Default: the chip group's size, else `md`. */
    size?: ChipSize
    /** How much bulk the chip keeps — half-strength on the fine-grained ladder (compact `md` = the `xs` chip's 24 px). Unset inherits the nearest `[data-density]` (a WChipGroup with a density cascades to its chips). */
    density?: Density
    /** Tints the chip (tags, statuses); selected chips take the colour's container. */
    color?: 'primary' | 'secondary' | 'tertiary' | 'error' | 'success' | 'warning'
    /** Liquid Glass: `true` (adaptive), `'light'`, `'dark'` or `false`; unset follows the chip group / site-wide setting. */
    glass?: GlassPreference
  }>(),
  { variant: 'assist', label: undefined, value: undefined, loadingLabel: 'Loading', removeLabel: undefined, href: undefined, to: undefined, size: undefined, density: undefined, color: undefined, glass: undefined },
)
const selected = defineModel<boolean>('selected', { default: false })
const emit = defineEmits<{ click: [e: MouseEvent]; remove: [] }>()
defineSlots<{ default?: () => unknown; leading?: () => unknown; trailing?: () => unknown }>()

const group = inject(CHIP_GROUP_KEY, null)
const root = ref<HTMLElement | null>(null)
/** The action element, also when it is a component (a router link): its `$el`. */
function setRoot(r: unknown) {
  root.value = r && typeof r === 'object' && '$el' in r ? ((r as { $el: HTMLElement }).$el ?? null) : ((r as HTMLElement | null) ?? null)
}
/** The whole chip (action + remove button). */
const chip = ref<HTMLElement | null>(null)
const isDisabled = computed(() => props.disabled || Boolean(group?.disabled.value))
useRipple(root, { disabled: () => isDisabled.value || Boolean(props.loading) })

const routerLink = resolveRouterLink()
/** `<a>` for `href` / a string `to`; the router's link for `to` while enabled; otherwise a button. */
const linkTarget = computed(() => props.href ?? (typeof props.to === 'string' ? props.to : undefined))
const tag = computed(() => {
  if (props.to !== undefined && routerLink && !isDisabled.value) return routerLink
  return linkTarget.value ? 'a' : 'button'
})
const actionAttrs = computed(() => {
  if (typeof tag.value !== 'string') return { to: props.to }
  if (tag.value === 'a') return { href: isDisabled.value ? undefined : linkTarget.value, 'aria-disabled': isDisabled.value ? 'true' : undefined }
  return { type: 'button', disabled: isDisabled.value ? true : undefined }
})

const isFilter = computed(() => props.variant === 'filter')
const chipSize = computed<ChipSize>(() => props.size ?? group?.size?.value ?? 'md')
const isOn = computed(() => (isFilter.value && group && props.value !== undefined ? group.isSelected(props.value) : selected.value))
const glassTint = useGlass(() => props.glass)
/** Thin glass, its bend kept in the rim (three tenths of the height) and clear of the label. */
const glassBezel = computed(() => ({ xs: 7, sm: 8, md: 10, lg: 12, xl: 14 })[chipSize.value])
/** The spinner fits the chip's height: from the 24 px xs chip to the 48 px xl one. */
const spinnerSize = computed(() => ({ xs: 12, sm: 14, md: 16, lg: 18, xl: 20 })[chipSize.value])

function onClick(e: MouseEvent) {
  if (isDisabled.value || props.loading) return
  if (isFilter.value) {
    if (group && props.value !== undefined) group.toggle(props.value)
    else selected.value = !selected.value
  }
  emit('click', e)
}
/** The action of the nearest enabled sibling chip on one side (skipping chips still leaving). */
function neighbour(side: 'prev' | 'next'): HTMLElement | null {
  const step = side === 'prev' ? 'previousElementSibling' : 'nextElementSibling'
  for (let el = chip.value?.[step] ?? null; el; el = el[step]) {
    if (!el.classList.contains('wk-chip') || [...el.classList].some((c) => c.endsWith('-leave-active'))) continue
    const action = el.querySelector<HTMLElement>('.wk-chip__action')
    if (action && !action.matches(':disabled')) return action
  }
  return null
}
let unmounted = false
onUnmounted(() => (unmounted = true))
/**
 * Asks the parent to remove the chip. If it does and focus was in the chip, focus moves to a
 * neighbour (Backspace: the previous one, like deleting text; otherwise the next), so keyboard
 * users keep their place instead of landing on <body>.
 */
function remove(prefer: 'prev' | 'next') {
  const el = chip.value
  const hadFocus = Boolean(el && el.contains(document.activeElement))
  const target = hadFocus ? (neighbour(prefer) ?? neighbour(prefer === 'prev' ? 'next' : 'prev')) : null
  emit('remove')
  if (!target) return
  void nextTick(() => {
    const now = document.activeElement
    // Removed, and focus is still in the (leaving) chip or fell to <body>: hand it on.
    if (unmounted && target.isConnected && (!now || now === document.body || el!.contains(now))) target.focus()
  })
}
function onKeydown(e: KeyboardEvent) {
  if (props.variant === 'input' && (e.key === 'Backspace' || e.key === 'Delete') && !isDisabled.value) {
    e.preventDefault()
    remove(e.key === 'Backspace' ? 'prev' : 'next')
  }
}
</script>

<template>
  <span
    ref="chip"
    v-bind="densityAttrs(density)"
    :class="[
      'wk-chip',
      `wk-chip--${variant}`,
      {
        'wk-chip--selected': isOn,
        'wk-chip--elevated': elevated,
        'wk-chip--disabled': isDisabled,
        'wk-chip--loading': loading,
        'wk-chip--has-leading': $slots.leading || (isFilter && isOn),
        [`wk-chip--${chipSize}`]: chipSize !== 'md',
        [`wk-chip--${color} wk-chip--colored`]: !!color,
        'wk-chip--glass': glassTint,
        'wk-chip--glass-dark': glassTint === 'dark',
      },
      $attrs.class,
    ]"
    :style="($attrs.style as any)"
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
    <component
      :is="tag"
      :ref="setRoot"
      class="wk-chip__action"
      :aria-pressed="isFilter ? (isOn ? 'true' : 'false') : undefined"
      :aria-busy="loading ? 'true' : undefined"
      @click="onClick"
      @keydown="onKeydown"
      v-bind="{ ...actionAttrs, ...$attrs, class: undefined, style: undefined }"
    >
      <span v-if="$slots.leading || isFilter" class="wk-chip__leading" aria-hidden="true">
        <svg v-if="isFilter && isOn" class="wk-chip__check" viewBox="0 0 24 24"><path d="M9.55 18 3.85 12.3l1.43-1.43 4.27 4.28 9.17-9.18 1.43 1.43Z" fill="currentColor" /></svg>
        <slot v-else name="leading" />
      </span>
      <span class="wk-chip__label"><slot>{{ label }}</slot></span>
      <span v-if="$slots.trailing && variant !== 'input'" class="wk-chip__trailing" aria-hidden="true"><slot name="trailing" /></span>
      <Transition name="wk-chip-spinner">
        <span v-if="loading" class="wk-chip__spinner">
          <WSpinner :size="spinnerSize" :thickness="2.5" />
          <span class="wk-visually-hidden">{{ loadingLabel }}</span>
        </span>
      </Transition>
    </component>
    <button
      v-if="variant === 'input'"
      type="button"
      class="wk-chip__remove"
      tabindex="-1"
      :disabled="isDisabled"
      :aria-label="removeLabel ?? `Remove ${label ?? ''}`.trim()"
      @click.stop="remove('next')"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" fill="currentColor" /></svg>
    </button>
  </span>
</template>
