<script setup lang="ts">
/**
 * WDivider — thin rule that groups content. Horizontal or vertical; full-bleed, `start`
 * inset (aligns with list text after a leading avatar/icon) or `middle` inset; optional
 * centred label ("or"). Semantic: `<hr>` / `role="separator"` (with aria-orientation when
 * vertical). Inside a WList it renders as `<li role="separator">` automatically.
 */
import { computed, inject, useSlots } from 'vue'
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
// The template has two branches so the unlabelled <hr> has no children at all: a v-if comment
// inside a void element is moved out by the HTML parser and breaks SSR hydration.
const slots = useSlots()
const labelled = computed(() => Boolean(props.label || slots.default))
// <hr> is void, so a label (prop *or* slot) needs a <div role="separator">.
const tag = computed(() => (inList ? 'li' : labelled.value || props.vertical ? 'div' : 'hr'))
const ariaOrientation = computed(() => (props.vertical && !props.decorative ? 'vertical' : undefined))
const classes = computed(() => ['wk-divider', `wk-divider--inset-${props.inset}`, { 'wk-divider--vertical': props.vertical, 'wk-divider--labelled': labelled.value }])
const role = computed(() => (props.decorative ? 'presentation' : tag.value === 'hr' ? undefined : 'separator'))
</script>

<template>
  <component :is="tag" v-if="labelled" :role="role" :aria-orientation="ariaOrientation" :class="classes">
    <span class="wk-divider__label"><slot>{{ label }}</slot></span>
  </component>
  <component :is="tag" v-else :role="role" :aria-orientation="ariaOrientation" :class="classes" />
</template>
