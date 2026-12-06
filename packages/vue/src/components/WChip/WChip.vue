<script setup lang="ts">
/**
 * WChip — M3 chip in four flavours:
 *  - `assist`     (default) a button for a contextual action ("Add to calendar")
 *  - `filter`     a toggle: `aria-pressed`, check mark that grows in with a spatial spring,
 *                 width change animated so neighbours slide instead of jumping
 *  - `input`      a piece of user input ("john@doe.com") with a remove button; Backspace /
 *                 Delete on the focused chip removes it (like editing text)
 *  - `suggestion` a quick reply / suggested query
 *
 * Inside WChipGroup, filter chips are driven by the group's v-model via `value`.
 */
import { computed, inject, ref } from 'vue'
import { useRipple } from '../../composables/useRipple.ts'
import { CHIP_GROUP_KEY, type ChipValue } from '../WChipGroup/context.ts'

defineOptions({ name: 'WChip' })

const props = withDefaults(
  defineProps<{
    variant?: 'assist' | 'filter' | 'input' | 'suggestion'
    label?: string
    value?: ChipValue
    elevated?: boolean
    disabled?: boolean
    /** Accessible label of the remove button (input chips). */
    removeLabel?: string
    href?: string
  }>(),
  { variant: 'assist', label: undefined, value: undefined, removeLabel: undefined, href: undefined },
)
const selected = defineModel<boolean>('selected', { default: false })
const emit = defineEmits<{ click: [e: MouseEvent]; remove: [] }>()
defineSlots<{ default?: () => unknown; leading?: () => unknown; trailing?: () => unknown }>()

const group = inject(CHIP_GROUP_KEY, null)
const root = ref<HTMLElement | null>(null)
const isDisabled = computed(() => props.disabled || Boolean(group?.disabled.value))
useRipple(root, { disabled: () => isDisabled.value })

const isFilter = computed(() => props.variant === 'filter')
const isOn = computed(() => (isFilter.value && group && props.value !== undefined ? group.isSelected(props.value) : selected.value))

function onClick(e: MouseEvent) {
  if (isDisabled.value) return
  if (isFilter.value) {
    if (group && props.value !== undefined) group.toggle(props.value)
    else selected.value = !selected.value
  }
  emit('click', e)
}
function onKeydown(e: KeyboardEvent) {
  if (props.variant === 'input' && (e.key === 'Backspace' || e.key === 'Delete') && !isDisabled.value) {
    e.preventDefault()
    emit('remove')
  }
}
</script>

<template>
  <span
    :class="[
      'wk-chip',
      `wk-chip--${variant}`,
      {
        'wk-chip--selected': isOn,
        'wk-chip--elevated': elevated,
        'wk-chip--disabled': isDisabled,
        'wk-chip--has-leading': $slots.leading || (isFilter && isOn),
      },
    ]"
  >
    <component
      :is="href ? 'a' : 'button'"
      ref="root"
      class="wk-chip__action"
      :type="href ? undefined : 'button'"
      :href="href && !isDisabled ? href : undefined"
      :disabled="!href && isDisabled ? true : undefined"
      :aria-disabled="href && isDisabled ? 'true' : undefined"
      :aria-pressed="isFilter ? (isOn ? 'true' : 'false') : undefined"
      @click="onClick"
      @keydown="onKeydown"
    >
      <span v-if="$slots.leading || isFilter" class="wk-chip__leading" aria-hidden="true">
        <svg v-if="isFilter && isOn" class="wk-chip__check" viewBox="0 0 24 24"><path d="M9.55 18 3.85 12.3l1.43-1.43 4.27 4.28 9.17-9.18 1.43 1.43Z" fill="currentColor" /></svg>
        <slot v-else name="leading" />
      </span>
      <span class="wk-chip__label"><slot>{{ label }}</slot></span>
      <span v-if="$slots.trailing && variant !== 'input'" class="wk-chip__trailing" aria-hidden="true"><slot name="trailing" /></span>
    </component>
    <button
      v-if="variant === 'input'"
      type="button"
      class="wk-chip__remove"
      tabindex="-1"
      :disabled="isDisabled"
      :aria-label="removeLabel ?? `Remove ${label ?? ''}`.trim()"
      @click.stop="emit('remove')"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" fill="currentColor" /></svg>
    </button>
  </span>
</template>

<style>
@layer wavekit.components {
  .wk-chip {
    --_bg: transparent;
    --_fg: var(--wk-color-on-surface-variant);
    --_border: var(--wk-color-outline-variant);
    position: relative;
    display: inline-flex;
    align-items: center;
    block-size: 32px;
    border-radius: var(--wk-radius-sm);
    background-color: var(--_bg);
    color: var(--_fg);
    box-shadow: inset 0 0 0 1px var(--_border);
    font-family: var(--wk-font-sans);
    font-size: var(--wk-type-label-lg-size);
    font-weight: var(--wk-type-label-lg-weight);
    letter-spacing: var(--wk-type-label-lg-tracking);
    vertical-align: middle;
    transition:
      background-color var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects),
      box-shadow var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects),
      color var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  /* 48 px touch target without changing the 32 px visual. */
  .wk-chip::after { content: ''; position: absolute; inset: -8px 0; }
  .wk-chip--assist, .wk-chip--suggestion { --_fg: var(--wk-color-on-surface); }
  .wk-chip--elevated { --_border: transparent; --_bg: var(--wk-color-surface-container-low); box-shadow: var(--wk-elevation-1); }
  .wk-chip--selected { --_bg: var(--wk-color-secondary-container); --_fg: var(--wk-color-on-secondary-container); --_border: transparent; }
  .wk-chip__action {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    block-size: 100%;
    padding-inline: 16px;
    border: 0;
    border-radius: inherit;
    background: none;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    text-decoration: none;
    cursor: pointer;
    overflow: hidden;
    -webkit-tap-highlight-color: transparent;
  }
  .wk-chip__action::before {
    content: ''; position: absolute; inset: 0; background-color: currentColor; opacity: 0;
    transition: opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  @media (hover: hover) { .wk-chip:not(.wk-chip--disabled) .wk-chip__action:hover::before { opacity: var(--wk-state-hover); } }
  .wk-chip__action:active::before { opacity: var(--wk-state-pressed); }
  .wk-chip__action:focus-visible { outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color); outline-offset: 2px; }
  .wk-chip--has-leading .wk-chip__action { padding-inline-start: 8px; }
  .wk-chip--input .wk-chip__action { padding-inline-end: 8px; }
  .wk-chip__leading, .wk-chip__trailing { display: inline-flex; align-items: center; justify-content: center; font-size: 18px; }
  .wk-chip__leading > :is(svg, img), .wk-chip__trailing > :is(svg, img) { inline-size: 18px; block-size: 18px; }
  .wk-chip__leading > img { border-radius: 50%; inline-size: 24px; block-size: 24px; }
  /* Filter check mark: the leading slot grows from 0 → 18 px so the label slides over. */
  .wk-chip--filter .wk-chip__leading {
    inline-size: 0;
    margin-inline-end: -8px;
    transition:
      inline-size var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial),
      margin var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial);
  }
  .wk-chip--filter.wk-chip--selected .wk-chip__leading { inline-size: 18px; margin-inline-end: 0; }
  .wk-chip__check { animation: wk-scale-in var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial); }
  .wk-chip__remove {
    position: relative;
    z-index: 1;
    display: grid;
    place-items: center;
    inline-size: 24px;
    block-size: 24px;
    margin-inline: -4px 4px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: inherit;
    cursor: pointer;
  }
  .wk-chip__remove::before { content: ''; position: absolute; inset: -12px -8px; }
  .wk-chip__remove svg { inline-size: 18px; block-size: 18px; }
  @media (hover: hover) { .wk-chip__remove:hover { background-color: color-mix(in oklab, currentColor 12%, transparent); } }
  .wk-chip--disabled { opacity: 0.38; }
  .wk-chip--disabled .wk-chip__action { cursor: not-allowed; }
}
</style>
