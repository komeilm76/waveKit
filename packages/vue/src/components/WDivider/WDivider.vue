<script setup lang="ts">
/**
 * WDivider — thin rule that groups content. Horizontal or vertical; full-bleed, `start`
 * inset (aligns with list text after a leading avatar/icon) or `middle` inset; optional
 * centred label ("or"). Semantic: `<hr>` / `role="separator"` (with aria-orientation when
 * vertical). Inside a WList it renders as `<li role="separator">` automatically.
 */
import { computed, inject } from 'vue'
import { LIST_KEY } from '../WList/context.ts'

defineOptions({ name: 'WDivider' })

const props = withDefaults(
  defineProps<{
    vertical?: boolean
    inset?: 'none' | 'start' | 'middle'
    label?: string
    /** Purely visual (no separator semantics) — e.g. between toolbar icons. */
    decorative?: boolean
  }>(),
  { inset: 'none', label: undefined },
)
defineSlots<{ default?: () => unknown }>()
const inList = inject(LIST_KEY, null) !== null
const tag = computed(() => (inList ? 'li' : props.label || props.vertical ? 'div' : 'hr'))
const role = computed(() => (props.decorative ? 'presentation' : tag.value === 'hr' ? undefined : 'separator'))
</script>

<template>
  <component
    :is="tag"
    :role="role"
    :aria-orientation="vertical && !decorative ? 'vertical' : undefined"
    :class="['wk-divider', `wk-divider--inset-${inset}`, { 'wk-divider--vertical': vertical, 'wk-divider--labelled': label || $slots.default }]"
  >
    <span v-if="label || $slots.default" class="wk-divider__label"><slot>{{ label }}</slot></span>
  </component>
</template>

<style>
@layer wavekit.components {
  .wk-divider {
    flex: none;
    box-sizing: content-box;
    block-size: 1px;
    margin: 0;
    padding: 0;
    border: 0;
    background-color: var(--wk-color-outline-variant);
    list-style: none;
  }
  .wk-divider--inset-start { margin-inline-start: 16px; }
  .wk-divider--inset-middle { margin-inline: 16px; }
  .wk-list--leading .wk-divider--inset-start { margin-inline-start: 72px; }
  .wk-divider--vertical { inline-size: 1px; block-size: auto; align-self: stretch; }
  .wk-divider--vertical.wk-divider--inset-middle { margin-inline: 0; margin-block: 8px; }
  .wk-divider--labelled {
    display: flex;
    align-items: center;
    gap: 16px;
    block-size: auto;
    background: none;
    color: var(--wk-color-on-surface-variant);
    font-family: var(--wk-font-sans);
    font-size: var(--wk-type-label-md-size);
  }
  .wk-divider--labelled::before, .wk-divider--labelled::after {
    content: '';
    flex: 1;
    block-size: 1px;
    background-color: var(--wk-color-outline-variant);
  }
}
</style>
