<script setup lang="ts">
/**
 * WChipGroup — groups filter chips under one v-model (single value or array).
 *
 * Layout adapts to the device: `scroll` (default on compact windows) keeps chips on a single
 * line that scrolls horizontally with scroll-snap and edge fades — the pattern people know
 * from every mobile app — while `wrap` (default elsewhere) lets them flow onto new lines.
 *
 * Keyboard: one tab stop for the whole group (roving tabindex). ←/→ (mirrored in RTL), Home and
 * End move between chips, Space/Enter toggles. Tab enters on the selected chip (single), or on the
 * first selected one until focus has been inside (multiple). `:roving="false"` puts every chip in
 * the Tab order again.
 *
 * `glass` (`true`, `'dark'`, `false`) is a scope for its chips, as `<WThemeProvider glass>` would be:
 * a chip's own `glass` still wins. A scrolling row of glass chips drops its edge fade (a mask would
 * hide the page from the glass).
 */
import type { GlassPreference } from '@wavekit/core'
import { computed, provide, ref, toRef } from 'vue'
import { densityAttrs, type Density } from '../../utils/density.ts'
import { provideGlassScope } from '../../composables/useGlass.ts'
import { useRovingFocus } from '../../composables/useRovingFocus.ts'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'
import { focusLeaves, useExposedFocus } from '../../utils/focus.ts'
import { CHIP_GROUP_KEY, type ChipSize, type ChipValue } from './context.ts'

defineOptions({ name: 'WChipGroup' })

const props = withDefaults(
  defineProps<{
    multiple?: boolean
    /** Single-select: forbid deselecting the active chip. */
    mandatory?: boolean
    layout?: 'auto' | 'wrap' | 'scroll'
    label?: string
    disabled?: boolean
    /** Form field name: one hidden input per selected value. */
    name?: string
    /**
     * Error state (`aria-invalid`, error-coloured chips), e.g. from `useForm`. Chip groups have no
     * supporting-text slot in M3, so a string message is not rendered: show it next to the group.
     */
    error?: string | boolean
    /** One tab stop with arrow keys between the chips (default). `false`: every chip is a tab stop. */
    roving?: boolean
    /** Size of the chips that don't set their own (`xs`–`xl`). */
    size?: ChipSize
    /** The group's density, cascaded to every chip that doesn't set its own (half-strength on the chips' fine-grained ladder). */
    density?: Density
    /** Liquid Glass for its chips (`true`, `'dark'`); `false` opts them out of the site-wide setting. */
    glass?: GlassPreference
  }>(),
  { layout: 'auto', label: undefined, name: undefined, error: undefined, roving: true, density: undefined, size: undefined, glass: undefined },
)
const model = defineModel<ChipValue | ChipValue[] | null>({ default: null })
/** `blur` fires once focus leaves the whole group (moving between chips is not a blur). */
const emit = defineEmits<{ change: [value: ChipValue | ChipValue[] | null]; blur: [e: FocusEvent] }>()
defineSlots<{ default?: () => unknown }>()

provideGlassScope(() => props.glass)

const root = ref<HTMLElement | null>(null)
const formValues = computed(() => (Array.isArray(model.value) ? model.value : model.value == null ? [] : [model.value]))
const sizeClass = useWindowSizeClass()
const scroll = computed(() => props.layout === 'scroll' || (props.layout === 'auto' && sizeClass.value === 'compact'))

provide(CHIP_GROUP_KEY, {
  disabled: toRef(props, 'disabled'),
  size: toRef(props, 'size'),
  isSelected: (v) => (Array.isArray(model.value) ? model.value.includes(v) : model.value === v),
  toggle(v) {
    let next: ChipValue | ChipValue[] | null
    if (props.multiple) {
      const cur = Array.isArray(model.value) ? model.value : model.value == null ? [] : [model.value]
      next = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]
      if (props.mandatory && (next as ChipValue[]).length === 0) return
    } else {
      next = model.value === v ? (props.mandatory ? v : null) : v
    }
    model.value = next
    emit('change', next)
  },
})

let entered = false
const roving = useRovingFocus(root, {
  orientation: 'horizontal',
  // The chip's own button (not an input chip's remove button, which stays out of the Tab order).
  items: '.wk-chip__action',
  enabled: () => props.roving,
  preferred: () => (props.multiple && entered ? null : root.value?.querySelector('.wk-chip__action[aria-pressed="true"]:not(:disabled)')),
})
function onFocusIn(e: FocusEvent) {
  entered = true
  roving.onFocusIn(e)
}
defineExpose({ focus: useExposedFocus() })
</script>

<template>
  <div
    ref="root"
    v-bind="densityAttrs(density)"
    role="group"
    :aria-label="label"
    :aria-invalid="error ? 'true' : undefined"
    :class="['wk-chip-group', scroll ? 'wk-chip-group--scroll' : 'wk-chip-group--wrap', { 'wk-chip-group--error': !!error }]"
    @focusin="onFocusIn"
    @keydown="roving.onKeydown"
    @focusout="(e: FocusEvent) => focusLeaves(e, root) && emit('blur', e)"
  >
    <slot />
    <template v-if="name"><input v-for="v in formValues" :key="String(v)" type="hidden" :name="name" :value="String(v)" /></template>
  </div>
</template>
