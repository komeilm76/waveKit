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
