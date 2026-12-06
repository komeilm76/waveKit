<script setup lang="ts">
/**
 * WBadge — small status dot or count anchored to the top-end corner of its slot content.
 *
 *  - `max` caps the number ("99+"); 0 hides the badge unless `showZero`.
 *  - Count changes pop with a fast spatial spring (re-keyed span); appearing/disappearing
 *    scales from the corner. Logical inset → correct corner in RTL.
 *  - The visual badge is aria-hidden; give it `label` ("3 unread messages") and that text
 *    is exposed to assistive tech instead of a bare "3".
 */
import { computed } from 'vue'

defineOptions({ name: 'WBadge' })

const props = withDefaults(
  defineProps<{
    content?: number | string
    max?: number
    dot?: boolean
    showZero?: boolean
    hidden?: boolean
    label?: string
    color?: 'error' | 'primary' | 'secondary' | 'tertiary'
    /** Badge on an inline element (text) instead of an icon / avatar. */
    inline?: boolean
  }>(),
  { content: undefined, max: 99, color: 'error', label: undefined },
)
defineSlots<{ default?: () => unknown }>()

const text = computed(() => {
  if (props.dot) return ''
  const c = props.content
  if (typeof c === 'number') return c > props.max ? `${props.max}+` : String(c)
  return c ?? ''
})
const visible = computed(() => !props.hidden && (props.dot || (text.value !== '' && (props.showZero || text.value !== '0'))))
</script>

<template>
  <span :class="['wk-badge', { 'wk-badge--inline': inline }]">
    <slot />
    <Transition name="wk-badge">
      <span
        v-if="visible"
        :class="['wk-badge__badge', `wk-badge__badge--${color}`, { 'wk-badge__badge--dot': dot }]"
        :aria-hidden="label || dot ? 'true' : undefined"
      >
        <span v-if="!dot" :key="text" class="wk-badge__text">{{ text }}</span>
      </span>
    </Transition>
    <span v-if="visible && label" class="wk-visually-hidden">{{ label }}</span>
  </span>
</template>

<style>
@layer wavekit.components {
  .wk-badge { position: relative; display: inline-flex; vertical-align: middle; }
  .wk-badge__badge {
    --_bg: var(--wk-color-error);
    --_fg: var(--wk-color-on-error);
    position: absolute;
    inset-block-start: 0;
    inset-inline-end: 0;
    translate: 40% -40%;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-inline-size: 16px;
    block-size: 16px;
    padding-inline: 4px;
    border-radius: var(--wk-radius-full);
    background-color: var(--_bg);
    color: var(--_fg);
    font-family: var(--wk-font-sans);
    font-size: var(--wk-type-label-sm-size);
    font-weight: 500;
    line-height: 1;
    font-variant-numeric: tabular-nums;
    pointer-events: none;
    white-space: nowrap;
    transition: min-inline-size var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial);
  }
  .wk-badge__badge:dir(rtl) { translate: -40% -40%; }
  .wk-badge--inline .wk-badge__badge { position: static; translate: none; margin-inline-start: 4px; align-self: center; }
  .wk-badge__badge--primary { --_bg: var(--wk-color-primary); --_fg: var(--wk-color-on-primary); }
  .wk-badge__badge--secondary { --_bg: var(--wk-color-secondary); --_fg: var(--wk-color-on-secondary); }
  .wk-badge__badge--tertiary { --_bg: var(--wk-color-tertiary); --_fg: var(--wk-color-on-tertiary); }
  .wk-badge__badge--dot { min-inline-size: 6px; inline-size: 6px; block-size: 6px; padding: 0; translate: 0 0; }
  .wk-badge__text { display: inline-block; animation: wk-badge-pop var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial); }
  @keyframes wk-badge-pop { from { transform: scale(0.4); opacity: 0; } }
  .wk-badge-enter-active { transition: transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial), opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects); }
  .wk-badge-leave-active { transition: transform var(--wk-duration-short2) var(--wk-ease-emphasized-accelerate), opacity var(--wk-duration-short2) linear; }
  .wk-badge-enter-from, .wk-badge-leave-to { transform: scale(0); opacity: 0; }
  @media (prefers-reduced-motion: reduce) { .wk-badge__text { animation: none; } }
  [data-wk-reduced-motion='true'] .wk-badge__text { animation: none; }
}
</style>
