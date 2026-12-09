<script setup lang="ts">
/**
 * WEmptyState — what to show when there is nothing to show (no results, an empty inbox, a first
 * run, an error page).
 *
 *  - `media` slot (an illustration or image), or an `icon` slot drawn in a tonal circle.
 *  - `headline` (a large number or word, e.g. "404"), `title`, `text`, and an `actions` slot for
 *    the next step: one primary action, at most one secondary.
 *  - `titleTag` sets the heading level, so the page outline stays correct (default `h2`).
 *  - Centred and width-limited. `size="sm"` fits inside cards, menus and table bodies.
 */
defineOptions({ name: 'WEmptyState' })

withDefaults(
  defineProps<{
    headline?: string
    title?: string
    text?: string
    titleTag?: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'p'
    size?: 'sm' | 'md'
  }>(),
  { headline: undefined, title: undefined, text: undefined, titleTag: 'h2', size: 'md' },
)
defineSlots<{ media?: () => unknown; icon?: () => unknown; default?: () => unknown; actions?: () => unknown }>()
</script>

<template>
  <div :class="['wk-empty-state', `wk-empty-state--${size}`]">
    <div v-if="$slots.media" class="wk-empty-state__media"><slot name="media" /></div>
    <div v-else-if="$slots.icon" class="wk-empty-state__icon" aria-hidden="true"><slot name="icon" /></div>
    <div v-if="headline" class="wk-empty-state__headline">{{ headline }}</div>
    <component :is="titleTag" v-if="title" class="wk-empty-state__title">{{ title }}</component>
    <div v-if="text || $slots.default" class="wk-empty-state__text"><slot>{{ text }}</slot></div>
    <div v-if="$slots.actions" class="wk-empty-state__actions"><slot name="actions" /></div>
  </div>
</template>
