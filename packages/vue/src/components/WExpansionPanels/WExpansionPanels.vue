<script setup lang="ts">
/**
 * WExpansionPanels — a group of WExpansionPanel (an accordion) under one v-model.
 *
 * - **Single** (default): opening a panel closes the open one; `v-model` is the open panel's
 *   `value` or `null`. Add `mandatory` to keep exactly one open (WAI-ARIA: the open header then
 *   reports `aria-disabled`).
 * - **Multiple**: any number open; `v-model` is an array.
 * - **Layout:** `connected` (default) panels share one surface with dividers; `separated` panels
 *   are individual cards with a gap.
 * - **Keyboard** (WAI-ARIA accordion): Tab visits every header; ↑/↓ move between headers,
 *   Home/End jump to the first/last; Enter/Space toggle.
 * - Content stays in the DOM while collapsed (hidden with `visibility`), so it is server-rendered,
 *   keeps its state, and is skipped by Tab and screen readers.
 */
import { findEnabledIndex, navigationIntent, toggleDisclosure } from '@wavekit/core'
import { provide, ref, toRef } from 'vue'
import { EXPANSION_PANELS_KEY, type ExpansionPanelValue, type ExpansionPanelVariant } from './context.ts'

defineOptions({ name: 'WExpansionPanels' })

const props = withDefaults(
  defineProps<{
    multiple?: boolean
    /** Single mode only: the open panel cannot be collapsed (one panel is always open). */
    mandatory?: boolean
    variant?: ExpansionPanelVariant
    /** `separated`: individual cards with a gap instead of one shared surface. */
    layout?: 'connected' | 'separated'
    /** Heading level wrapping each header button (`h2`–`h6`); match your page outline. */
    headingLevel?: 2 | 3 | 4 | 5 | 6
    disabled?: boolean
  }>(),
  { variant: 'elevated', layout: 'connected', headingLevel: 3 },
)
const model = defineModel<ExpansionPanelValue | ExpansionPanelValue[] | null>({ default: null })
const emit = defineEmits<{ change: [value: ExpansionPanelValue | ExpansionPanelValue[] | null] }>()
defineSlots<{ default?: () => unknown }>()

const root = ref<HTMLElement | null>(null)

const isOpen = (v: ExpansionPanelValue) => (Array.isArray(model.value) ? model.value.includes(v) : model.value === v)
const canToggle = (v: ExpansionPanelValue) => props.multiple || !props.mandatory || !isOpen(v)

provide(EXPANSION_PANELS_KEY, {
  isOpen,
  canToggle,
  toggle(v) {
    if (!canToggle(v)) return
    const next = toggleDisclosure(model.value, v, props.multiple)
    model.value = next
    emit('change', next)
  },
  variant: toRef(props, 'variant'),
  connected: toRef(() => props.layout === 'connected'),
  headingLevel: toRef(props, 'headingLevel'),
  disabled: toRef(props, 'disabled'),
})

/** ↑/↓/Home/End between this group's own headers (nested groups keep their own). */
function onKeydown(e: KeyboardEvent) {
  const intent = navigationIntent(e.key, 'vertical')
  const target = e.target as HTMLElement | null
  if (!intent || !root.value || !target?.classList.contains('wk-expansion-panel__header')) return
  const headers = [...root.value.querySelectorAll<HTMLButtonElement>(':scope > .wk-expansion-panel > .wk-expansion-panel__heading > .wk-expansion-panel__header')]
  const from = headers.indexOf(target as HTMLButtonElement)
  if (from < 0) return
  const off = (i: number) => headers[i]!.disabled
  const n = headers.length
  const i =
    intent === 'first' ? findEnabledIndex(off, n, -1, 1, false)
    : intent === 'last' ? findEnabledIndex(off, n, n, -1, false)
    : findEnabledIndex(off, n, from, intent === 'next' ? 1 : -1)
  e.preventDefault()
  headers[i]?.focus()
}
</script>

<template>
  <div
    ref="root"
    :class="['wk-expansion-panels', `wk-expansion-panels--${layout}`, layout === 'connected' && `wk-expansion-panels--${variant}`]"
    @keydown="onKeydown"
  >
    <slot />
  </div>
</template>
