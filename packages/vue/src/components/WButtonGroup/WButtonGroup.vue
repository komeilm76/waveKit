<script setup lang="ts">
/**
 * WButtonGroup — M3 Expressive button groups.
 *
 *  - `standard`: separate buttons that **shape-shift on press**: the pressed button widens
 *    and its neighbours yield the space (one spring, so the row feels physically connected),
 *    and its corners tighten.
 *  - `connected`: one segmented control — 2 px gaps, small inner corners, round outer corners;
 *    the **selected button morphs to fully round**.
 *
 * Selection (`select="single" | "multiple"`): toggle buttons with `aria-pressed`, `v-model`
 * is the value (single) or an array (multiple). `mandatory` keeps one selected in single
 * mode. Works with `items` or with WButtons in the default slot (shape behaviour only).
 */
import { computed } from 'vue'
import WButton from '../WButton/WButton.vue'
import type { ButtonColor, ButtonSize, ButtonVariant } from '../WButton/types.ts'
import type { ButtonGroupItem, ButtonGroupValue } from './types.ts'

defineOptions({ name: 'WButtonGroup' })

const props = withDefaults(
  defineProps<{
    items?: ButtonGroupItem[]
    variant?: 'standard' | 'connected'
    /** Button style for unselected items. Selected items use `filled`. */
    buttonVariant?: ButtonVariant
    color?: ButtonColor
    size?: ButtonSize
    select?: 'none' | 'single' | 'multiple'
    mandatory?: boolean
    label?: string
    block?: boolean
  }>(),
  { items: () => [], variant: 'standard', buttonVariant: 'tonal', color: 'primary', size: 'md', select: 'none', label: undefined },
)
const model = defineModel<ButtonGroupValue | ButtonGroupValue[] | null>({ default: null })
const emit = defineEmits<{ click: [value: ButtonGroupValue, e: MouseEvent] }>()
defineSlots<{ default?: () => unknown }>()

const selected = computed(() => new Set<ButtonGroupValue>(Array.isArray(model.value) ? model.value : model.value == null ? [] : [model.value]))
const isSelected = (v: ButtonGroupValue) => selected.value.has(v)

function onClick(item: ButtonGroupItem, e: MouseEvent) {
  emit('click', item.value, e)
  if (props.select === 'single') {
    if (isSelected(item.value)) {
      if (!props.mandatory) model.value = null
    } else model.value = item.value
  } else if (props.select === 'multiple') {
    const next = new Set(selected.value)
    if (next.has(item.value)) next.delete(item.value)
    else next.add(item.value)
    model.value = props.items.map((i) => i.value).filter((v) => next.has(v))
  }
}
</script>

<template>
  <div
    role="group"
    :aria-label="label"
    :class="['wk-button-group', `wk-button-group--${variant}`, `wk-button-group--${size}`, { 'wk-button-group--block': block }]"
  >
    <slot>
      <WButton
        v-for="item in items"
        :key="item.value"
        :variant="select !== 'none' && isSelected(item.value) ? 'filled' : buttonVariant"
        :color="color"
        :size="size"
        :icon="!item.label"
        :disabled="item.disabled"
        :aria-label="item.ariaLabel"
        :aria-pressed="select === 'none' ? undefined : isSelected(item.value) ? 'true' : 'false'"
        :class="{ 'wk-button--selected': select !== 'none' && isSelected(item.value) }"
        @click="onClick(item, $event)"
      >
        <template v-if="item.icon" #leading><span class="wk-button-group__svg" aria-hidden="true" v-html="item.icon" /></template>
        <template v-if="item.label">{{ item.label }}</template>
      </WButton>
    </slot>
  </div>
</template>

<style>
@layer wavekit.components {
  .wk-button-group { display: inline-flex; align-items: center; gap: 8px; }
  .wk-button-group--block { display: flex; }
  .wk-button-group--block > .wk-button { flex: 1; }
  .wk-button-group--xs, .wk-button-group--sm { gap: 4px; }
  .wk-button-group__svg { display: inline-flex; inline-size: 100%; block-size: 100%; }
  .wk-button-group__svg > svg { inline-size: 100%; block-size: 100%; fill: currentColor; }

  /* ── standard: pressed button widens, neighbours yield ── */
  .wk-button-group--standard > .wk-button {
    transition-property: transform, border-radius, padding, inline-size, box-shadow, background-color, color, border-color;
    transition-duration: var(--wk-spring-fast-spatial-duration), var(--wk-spring-fast-spatial-duration), var(--wk-spring-fast-spatial-duration), var(--wk-spring-fast-spatial-duration), var(--wk-spring-default-effects-duration), var(--wk-spring-default-effects-duration), var(--wk-spring-default-effects-duration), var(--wk-spring-default-effects-duration);
    transition-timing-function: var(--wk-spring-fast-spatial), var(--wk-spring-fast-spatial), var(--wk-spring-fast-spatial), var(--wk-spring-fast-spatial), var(--wk-spring-default-effects), var(--wk-spring-default-effects), var(--wk-spring-default-effects), var(--wk-spring-default-effects);
  }
  .wk-button-group--standard > .wk-button[data-pressed] { transform: none; padding-inline: calc(var(--_px) * 1.3); }
  .wk-button-group--standard > .wk-button:has(+ .wk-button[data-pressed]),
  .wk-button-group--standard > .wk-button[data-pressed] + .wk-button { padding-inline: calc(var(--_px) * 0.7); }
  .wk-button-group--standard > .wk-button--icon[data-pressed] { inline-size: calc(var(--_h) * 1.25); }
  .wk-button-group--standard > .wk-button--icon:has(+ .wk-button[data-pressed]),
  .wk-button-group--standard > .wk-button[data-pressed] + .wk-button--icon { inline-size: calc(var(--_h) * 0.85); }
  .wk-button-group--standard > .wk-button--selected { --_radius: var(--wk-radius-md); }

  /* ── connected: segmented, selected morphs to round ── */
  .wk-button-group--connected { gap: 2px; }
  .wk-button-group--connected > .wk-button { --_inner: var(--wk-radius-sm); border-radius: var(--_inner); }
  .wk-button-group--connected.wk-button-group--lg > .wk-button,
  .wk-button-group--connected.wk-button-group--xl > .wk-button { --_inner: var(--wk-radius-md); }
  .wk-button-group--connected > .wk-button:first-child { border-start-start-radius: var(--_radius); border-end-start-radius: var(--_radius); }
  .wk-button-group--connected > .wk-button:last-child { border-start-end-radius: var(--_radius); border-end-end-radius: var(--_radius); }
  .wk-button-group--connected > .wk-button.wk-button--selected { border-radius: var(--_radius); }
  .wk-button-group--connected > .wk-button[data-pressed] { transform: scale(0.97); border-radius: var(--_inner); }

  @media (prefers-reduced-motion: reduce) {
    .wk-button-group--standard > .wk-button[data-pressed],
    .wk-button-group--standard > .wk-button:has(+ .wk-button[data-pressed]),
    .wk-button-group--standard > .wk-button[data-pressed] + .wk-button { padding-inline: var(--_px); }
  }
}
</style>
