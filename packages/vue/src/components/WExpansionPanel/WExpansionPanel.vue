<script setup lang="ts">
/**
 * WExpansionPanel — a header that expands to reveal content (WAI-ARIA accordion/disclosure).
 *
 * Use inside WExpansionPanels for an accordion, or on its own with `v-model:open`.
 * The header is a real `<button aria-expanded>` inside a heading (`heading-level`); the content is
 * a labelled region. Content stays rendered while collapsed (hidden with `visibility`, so it is
 * skipped by Tab and screen readers) and animates its height with the motion scheme's spring.
 *
 * Slots: `title`, `subtitle`, `icon` (leading), `default` (content), `actions` (footer buttons).
 */
import { computed, inject, ref, useId, watch } from 'vue'
import { rescueFocus } from '../../utils/focus.ts'
import { EXPANSION_PANELS_KEY, type ExpansionPanelValue, type ExpansionPanelVariant } from '../WExpansionPanels/context.ts'

defineOptions({ name: 'WExpansionPanel' })

const props = withDefaults(
  defineProps<{
    title?: string
    /** Supporting text under the title (e.g. the current setting). */
    subtitle?: string
    /** Identifies the panel in WExpansionPanels' v-model (defaults to an auto id). */
    value?: ExpansionPanelValue
    disabled?: boolean
    /** Standalone only; inside WExpansionPanels the group's variant applies. */
    variant?: ExpansionPanelVariant
    /** Standalone only (`h2`–`h6`); inside WExpansionPanels the group's level applies. */
    headingLevel?: 2 | 3 | 4 | 5 | 6
  }>(),
  { title: undefined, subtitle: undefined, value: undefined, variant: undefined, headingLevel: undefined },
)
/** Standalone open state. Inside a group it mirrors the group's state (and is written back on toggle). */
const openModel = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ toggle: [open: boolean] }>()
defineSlots<{ default?: () => unknown; title?: () => unknown; subtitle?: () => unknown; icon?: () => unknown; actions?: () => unknown }>()

const group = inject(EXPANSION_PANELS_KEY, null)
const uid = useId()
const key = computed<ExpansionPanelValue>(() => props.value ?? uid)
const headerId = `${uid}-header`
const regionId = `${uid}-region`

const open = computed(() => (group ? group.isOpen(key.value) : openModel.value))
const inactive = computed(() => props.disabled || (group?.disabled.value ?? false))
/** Mandatory single groups: the open panel's header cannot collapse it. */
const locked = computed(() => group != null && !group.canToggle(key.value))
const variant = computed(() => group?.variant.value ?? props.variant ?? 'elevated')
/** In a connected group the group draws the surface; otherwise the panel is its own card. */
const ownSurface = computed(() => !group || !group.connected.value)
const heading = computed(() => `h${group?.headingLevel.value ?? props.headingLevel ?? 3}`)

const headerEl = ref<HTMLButtonElement | null>(null)
const regionEl = ref<HTMLElement | null>(null)
// Collapsed (by its header, a Cancel button inside it, or another panel opening) while focus was in
// the content: the content turns `visibility: hidden`, so hand the focus to this panel's header.
watch(open, (isOpen) => !isOpen && rescueFocus(regionEl.value, headerEl.value))

function toggle() {
  if (inactive.value || locked.value) return
  // Toggling always flips this panel. Computed before writing: a model ref reads stale right after a write.
  const next = !open.value
  group?.toggle(key.value)
  openModel.value = next
  emit('toggle', next)
}
</script>

<template>
  <div
    :class="[
      'wk-expansion-panel',
      ownSurface && `wk-expansion-panel--${variant}`,
      { 'wk-expansion-panel--open': open, 'wk-expansion-panel--disabled': inactive },
    ]"
  >
    <component :is="heading" class="wk-expansion-panel__heading">
      <button
        :id="headerId"
        ref="headerEl"
        type="button"
        class="wk-expansion-panel__header"
        :aria-expanded="open"
        :aria-controls="regionId"
        :aria-disabled="locked ? 'true' : undefined"
        :disabled="inactive"
        @click="toggle"
      >
        <span v-if="$slots.icon" class="wk-expansion-panel__icon" aria-hidden="true"><slot name="icon" /></span>
        <span class="wk-expansion-panel__text">
          <span class="wk-expansion-panel__title"><slot name="title">{{ title }}</slot></span>
          <span v-if="subtitle || $slots.subtitle" class="wk-expansion-panel__subtitle"><slot name="subtitle">{{ subtitle }}</slot></span>
        </span>
        <svg class="wk-expansion-panel__chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.4 6 9.4 7.4 8l4.6 4.6L16.6 8 18 9.4Z" /></svg>
      </button>
    </component>
    <div :id="regionId" ref="regionEl" role="region" :aria-labelledby="headerId" class="wk-expansion-panel__region">
      <div class="wk-expansion-panel__clip">
        <div v-if="$slots.default" class="wk-expansion-panel__body"><slot /></div>
        <div v-if="$slots.actions" class="wk-expansion-panel__actions"><slot name="actions" /></div>
      </div>
    </div>
  </div>
</template>
