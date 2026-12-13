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
 * **Toggle group** (`select="single" | "multiple"`, Vuetify's `v-btn-toggle`): toggle buttons with
 * `aria-pressed`; `v-model` is the value (single) or an array in document order (multiple).
 * Either pass `items`, or put WButtons with a `value` in the default slot — they become toggle
 * buttons of the group (each keeps its own variant, with the M3 toggle colours). `mandatory`
 * never lets the last selection go (`'force'` also selects the first enabled button while
 * nothing is selected); `max` caps a multiple selection; `disabled` disables every button.
 *
 * **Keyboard:** a toggle group is one widget with one tab stop (roving tabindex): ←/→ (mirrored in
 * RTL), Home and End move focus, Space/Enter toggles. Tab enters on the selected button (single),
 * or on the first selected one until you have moved inside the group (multiple). A group of plain
 * actions (`select="none"`) keeps every button in the Tab order; `roving` opts it in (or a toggle
 * group out).
 *
 * `glass` (`true`, `'dark'`, `false`) is a scope for every button in the group, from `items` or the
 * slot, as `<WThemeProvider glass>` would be: a button's own `glass` still wins. `connected` glass
 * buttons keep the segmented shape, each a glass segment.
 */
import { computed, onMounted, provide, ref, shallowReactive, watch } from 'vue'
import { provideGlassScope, useGlass } from '../../composables/useGlass.ts'
import { useRovingFocus } from '../../composables/useRovingFocus.ts'
import type { GlassPreference } from '../../context.ts'
import { focusLeaves, useExposedFocus } from '../../utils/focus.ts'
import WButton from '../WButton/WButton.vue'
import type { ButtonColor, ButtonSize, ButtonVariant } from '../WButton/types.ts'
import { BUTTON_GROUP_KEY } from './context.ts'
import type { ButtonGroupContext, ButtonGroupItem, ButtonGroupValue } from './types.ts'

defineOptions({ name: 'WButtonGroup' })

const props = withDefaults(
  defineProps<{
    items?: ButtonGroupItem[]
    /** `standard` (default): separate buttons that shape-shift on press. `connected`: one segmented
     * control (2 px gaps, small inner corners, round outer ends). */
    variant?: 'standard' | 'connected'
    /** Button style for unselected items. Selected items use `filled`. */
    buttonVariant?: ButtonVariant
    color?: ButtonColor
    size?: ButtonSize
    /** Liquid Glass for the group's buttons (`true`, `'dark'`); `false` opts them out of the site-wide setting. */
    glass?: GlassPreference
    select?: 'none' | 'single' | 'multiple'
    /** Keep at least one selected; `'force'` also selects the first enabled button while none is. */
    mandatory?: boolean | 'force'
    /** Most buttons selected at once (`select="multiple"`). */
    max?: number
    /** Disables every button of the group. */
    disabled?: boolean
    label?: string
    /** Full width, buttons share it equally: `true` always, `'compact'` only in compact windows. */
    block?: boolean | 'compact'
    /** Form field name (selection modes): one hidden input per selected value. */
    name?: string
    /** Error state (`aria-invalid`), e.g. from `useForm`. A string message is not rendered: show it next to the group. */
    error?: string | boolean
    /**
     * One tab stop, arrow keys between the buttons. Default: on for toggle groups (`select` single /
     * multiple), off for a group of actions.
     */
    roving?: boolean
  }>(),
  { items: () => [], variant: 'standard', buttonVariant: 'tonal', color: 'primary', size: 'md', glass: undefined, select: 'none', mandatory: false, max: undefined, label: undefined, name: undefined, error: undefined, roving: undefined },
)
const model = defineModel<ButtonGroupValue | ButtonGroupValue[] | null>({ default: null })
/** `change` fires when a click changes the selection; `blur` once focus leaves the whole group. */
provideGlassScope(() => props.glass)
/** The group's own tint (its error outline sits over the backdrop, beside the glass buttons). */
const glassTint = useGlass(() => props.glass)
const emit = defineEmits<{
  click: [value: ButtonGroupValue, e: MouseEvent]
  change: [value: ButtonGroupValue | ButtonGroupValue[] | null]
  blur: [e: FocusEvent]
}>()
const root = ref<HTMLElement | null>(null)
defineSlots<{ default?: () => unknown }>()

const selected = computed(() => new Set<ButtonGroupValue>(Array.isArray(model.value) ? model.value : model.value == null ? [] : [model.value]))
const isSelected = (v: ButtonGroupValue) => selected.value.has(v)

/* slotted WButtons with a value */
interface Member { value: () => ButtonGroupValue | undefined; el: () => HTMLElement | null; disabled: () => boolean }
const members = shallowReactive(new Set<Member>())
/** Buttons in document order (items, or the slotted members), with their disabled state. */
function ordered(): Array<{ value: ButtonGroupValue; disabled: boolean }> {
  if (props.items.length) return props.items.map((i) => ({ value: i.value, disabled: !!i.disabled }))
  return [...members]
    .filter((m) => m.value() !== undefined)
    .sort((a, b) => {
      const x = a.el()
      const y = b.el()
      if (!x || !y) return 0
      return x.compareDocumentPosition(y) & 4 /* FOLLOWING */ ? -1 : 1
    })
    .map((m) => ({ value: m.value()!, disabled: m.disabled() }))
}

function commit(next: ButtonGroupValue | ButtonGroupValue[] | null) {
  model.value = next
  emit('change', next)
}

function toggle(value: ButtonGroupValue, e: MouseEvent) {
  emit('click', value, e)
  if (props.disabled) return
  const on = isSelected(value)
  if (props.select === 'single') {
    if (on && props.mandatory) return
    commit(on ? null : value)
  } else if (props.select === 'multiple') {
    const set = new Set(selected.value)
    if (on) {
      if (props.mandatory && set.size <= 1) return
      set.delete(value)
    } else {
      if (props.max !== undefined && set.size >= props.max) return
      set.add(value)
    }
    // document order; values the group doesn't render (yet) are kept, after them
    const order = ordered().map((b) => b.value)
    commit([...order.filter((v) => set.has(v)), ...[...set].filter((v) => !order.includes(v))])
  }
}

/* mandatory="force": while nothing is selected, the first enabled button is */
function force() {
  if (props.mandatory !== 'force' || props.select === 'none' || selected.value.size) return
  const first = ordered().find((b) => !b.disabled)
  if (first) commit(props.select === 'multiple' ? [first.value] : first.value)
}
const mounted = ref(false)
onMounted(() => {
  mounted.value = true
  force()
})
watch([selected, () => members.size, () => props.items, () => props.mandatory, () => props.select], () => mounted.value && force(), { flush: 'post' })

const context: ButtonGroupContext = {
  get selectable() {
    return props.select !== 'none'
  },
  get disabled() {
    return props.disabled
  },
  isSelected,
  toggle,
  register(value, el, disabled) {
    const m: Member = { value, el, disabled }
    members.add(m)
    return () => members.delete(m)
  },
}
provide(BUTTON_GROUP_KEY, context)

/* Roving focus. A single group enters on its selected button (like a radio group). A multiple
   group enters on the first selected one until focus has been inside; from then on it remembers
   the last focused button (like a toolbar). */
let entered = false
const roving = useRovingFocus(root, {
  orientation: 'horizontal',
  enabled: () => props.roving ?? props.select !== 'none',
  preferred: () => (props.select === 'multiple' && entered ? null : root.value?.querySelector('[aria-pressed="true"]:not(:disabled)')),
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
    role="group"
    :aria-label="label"
    :aria-invalid="error ? 'true' : undefined"
    :class="['wk-button-group', `wk-button-group--${variant}`, `wk-button-group--${size}`, { 'wk-button-group--block': block === true, 'wk-button-group--block-compact': block === 'compact', 'wk-button-group--error': !!error, 'wk-button-group--glass-dark': glassTint === 'dark' }]"
    @focusin="onFocusIn"
    @keydown="roving.onKeydown"
    @focusout="(e: FocusEvent) => focusLeaves(e, root) && emit('blur', e)"
  >
    <slot>
      <WButton
        v-for="item in items"
        :key="item.value"
        :variant="select !== 'none' && isSelected(item.value) ? 'filled' : buttonVariant"
        :color="color"
        :size="size"
        :icon="!item.label"
        :disabled="disabled || item.disabled"
        :aria-label="item.ariaLabel"
        :aria-pressed="select === 'none' ? undefined : isSelected(item.value) ? 'true' : 'false'"
        :class="{ 'wk-button--selected': select !== 'none' && isSelected(item.value) }"
        @click="toggle(item.value, $event)"
      >
        <template v-if="item.icon" #leading><span class="wk-button-group__svg" aria-hidden="true" v-html="item.icon" /></template>
        <template v-if="item.label" #default>{{ item.label }}</template>
      </WButton>
    </slot>
    <template v-if="name && select !== 'none'"><input v-for="v in selected" :key="String(v)" type="hidden" :name="name" :value="String(v)" /></template>
  </div>
</template>
