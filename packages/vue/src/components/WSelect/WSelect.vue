<script setup lang="ts">
/**
 * WSelect — select-only combobox (WAI-ARIA APG pattern), single or multiple.
 *
 *  - Focus stays on the combobox; the active option is conveyed with aria-activedescendant,
 *    so screen readers announce options while the caret never leaves the field.
 *  - Closed: ↓ ↑ Enter Space Alt+↓ open; typing a letter changes the selection directly,
 *    exactly like a native <select>.
 *  - Open: ↑ ↓ Home End PageUp PageDown move, type-to-select, Enter / Space choose, Tab chooses
 *    and moves on, Esc closes.
 *  - Phones (compact window): opens as a bottom sheet with large rows, instead of a small
 *    dropdown that the finger covers. `sheet="never"` keeps the dropdown everywhere.
 *  - Native form participation through hidden inputs (`name`).
 */
import { createTypeahead, findEnabledIndex, isTypeaheadKey, navigationIntent } from '@wavekit/core'
import { computed, nextTick, ref, useAttrs, useId, watch, type HTMLAttributes } from 'vue'
import { useVirtualList } from '../../composables/useVirtualList.ts'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'
import WDialog from '../WDialog/WDialog.vue'
import WPopover from '../WPopover/WPopover.vue'
import WSpinner from '../WSpinner/WSpinner.vue'
import type { SelectOption, SelectValue } from './types.ts'
import { useFieldGlass, type FieldSize, type FieldVariant } from '../../utils/field.ts'
import { densityAttrs, type Density } from '../../utils/density.ts'
import type { GlassPreference } from '../../context.ts'
import WGlass from '../WGlass/WGlass.vue'

// Attributes (aria-*, data-*, listeners) belong to the combobox trigger; class/style to the field root.
defineOptions({ name: 'WSelect', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    options: Array<SelectOption | string>
    label?: string
    placeholder?: string
    /** `filled` (default), `outlined`, or `underlined` (a bottom line only: dense forms, inline editing). */
    variant?: FieldVariant
    /** Liquid Glass container (`true` adaptive, `'dark'`); `false` opts out of the site-wide setting. Replaces the variant's container; the option list opens on a matching frosted panel. */
    glass?: GlassPreference
    /** Height: `xs` 40 · `sm` 48 · `md` 56 (default) · `lg` 64 · `xl` 72 px. */
    size?: FieldSize
    /** How much vertical bulk the field keeps: `default` (roomiest), `comfortable`, `compact` (densest). Unset inherits the nearest `[data-density]`. */
    density?: Density
    multiple?: boolean
    helper?: string
    error?: string | boolean
    disabled?: boolean
    /** Focusable and submitted, but the list does not open and typeahead does not select. */
    readonly?: boolean
    /** Options are being fetched: a spinner in the field and `aria-busy`; the list still opens. */
    loading?: boolean
    required?: boolean
    name?: string
    sheet?: 'auto' | 'always' | 'never'
    /** Separator used to display multiple values. */
    separator?: string
    /** Render only visible rows. `auto` = when there are more than 100 options. */
    virtual?: boolean | 'auto'
    /** UI strings (localise them): `done` closes the phone sheet in `multiple` mode. */
    labels?: { done?: string }
  }>(),
  { variant: 'filled', glass: undefined, size: 'md', sheet: 'auto', separator: ', ', virtual: 'auto', label: undefined, placeholder: undefined, helper: undefined, error: undefined, name: undefined, labels: () => ({}) },
)
const model = defineModel<SelectValue | SelectValue[] | null>({ default: null })
const emit = defineEmits<{ change: [value: SelectValue | SelectValue[] | null] }>()
defineSlots<{ option?: (p: { option: SelectOption; selected: boolean }) => unknown; leading?: () => unknown }>()

const uid = useId()
const ids = { label: `wk-select-label-${uid}`, listbox: `wk-select-listbox-${uid}`, support: `wk-select-support-${uid}` }
const optionId = (i: number) => `wk-select-opt-${uid}-${i}`

const open = ref(false)
const focused = ref(false)
const active = ref(-1)
const combobox = ref<HTMLElement | null>(null)
const listbox = ref<HTMLElement | null>(null)
const popList = ref<HTMLElement | null>(null)
const sizeClass = useWindowSizeClass()
const asSheet = computed(() => props.sheet === 'always' || (props.sheet === 'auto' && sizeClass.value === 'compact'))
const typeahead = createTypeahead()

const opts = computed<SelectOption[]>(() => props.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)))
const disabledAt = (i: number) => Boolean(opts.value[i]?.disabled)

const isVirtual = computed(() => props.virtual === true || (props.virtual === 'auto' && opts.value.length > 100))
const virt = useVirtualList({
  enabled: isVirtual,
  count: () => opts.value.length,
  list: computed(() => (asSheet.value ? listbox.value : popList.value)),
})
const visible = computed(() => {
  const { start, end } = virt.range.value
  return opts.value.slice(start, end).map((o, k) => ({ o, i: start + k }))
})
const selectedValues = computed<SelectValue[]>(() =>
  Array.isArray(model.value) ? model.value : model.value === null || model.value === undefined ? [] : [model.value],
)
const isSelected = (o: SelectOption) => selectedValues.value.includes(o.value)
const display = computed(() =>
  opts.value
    .filter(isSelected)
    .map((o) => o.label)
    .join(props.separator),
)
const floated = computed(() => Boolean(display.value) || open.value || focused.value || Boolean(props.placeholder))
const hasError = computed(() => Boolean(props.error))
const fieldGlass = useFieldGlass(
  () => props.glass,
  () => props.variant,
  () => props.size,
  () => ({ error: hasError.value, focused: focused.value || open.value, locked: props.disabled || props.readonly }),
)
const supportText = computed(() => (typeof props.error === 'string' && props.error ? props.error : props.helper))

function firstSelectedIndex(): number {
  const i = opts.value.findIndex(isSelected)
  return i >= 0 ? i : findEnabledIndex(disabledAt, opts.value.length, -1, 1)
}

function setActive(i: number) {
  active.value = i
  virt.reveal(i) // synchronously renders row i (aria-activedescendant must exist)…
  void nextTick(() => virt.reveal(i)) // …and scrolls once the list is mounted
}

function openList(at?: 'first' | 'last') {
  if (props.disabled || props.readonly || open.value) return
  open.value = true
  const n = opts.value.length
  setActive(at === 'last' ? findEnabledIndex(disabledAt, n, n, -1) : at === 'first' ? findEnabledIndex(disabledAt, n, -1, 1) : firstSelectedIndex())
}

function closeList(focusCombobox = true) {
  if (!open.value) return
  open.value = false
  typeahead.reset()
  if (focusCombobox) void nextTick(() => combobox.value?.focus({ preventScroll: true }))
}

function choose(i: number) {
  const o = opts.value[i]
  if (!o || o.disabled) return
  let next: SelectValue | SelectValue[]
  if (props.multiple) {
    const cur = selectedValues.value
    next = cur.includes(o.value) ? cur.filter((v) => v !== o.value) : [...cur, o.value]
  } else {
    next = o.value
  }
  active.value = i
  // Like a native select: picking the option that is already selected changes nothing (this is
  // also what Tab does on an open list whose active option is the current value).
  if (props.multiple || next !== model.value) {
    model.value = next
    emit('change', next)
  }
  if (!props.multiple) closeList()
}

function move(intent: 'next' | 'prev' | 'first' | 'last' | 'page-up' | 'page-down') {
  const n = opts.value.length
  const from = active.value
  let i: number
  if (intent === 'first') i = findEnabledIndex(disabledAt, n, -1, 1)
  else if (intent === 'last') i = findEnabledIndex(disabledAt, n, n, -1)
  else if (intent === 'page-down') i = findEnabledIndex(disabledAt, n, Math.min(n - 1, from + 10) - 1, 1, false)
  else if (intent === 'page-up') i = findEnabledIndex(disabledAt, n, Math.max(0, from - 10) + 1, -1, false)
  else i = findEnabledIndex(disabledAt, n, from, intent === 'next' ? 1 : -1, false)
  setActive(i)
}

function onKeydown(e: KeyboardEvent) {
  if (props.disabled) return
  if (!open.value) {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault()
      openList(e.key === 'ArrowUp' && !selectedValues.value.length ? 'last' : undefined)
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      openList(e.key === 'Home' ? 'first' : 'last')
    } else if (isTypeaheadKey(e) && !props.multiple && !props.readonly) {
      const i = typeahead.search(e.key, opts.value.map((o) => o.label), firstSelectedIndex(), disabledAt)
      if (i >= 0) choose(i)
    }
    return
  }
  const intent = navigationIntent(e.key, 'vertical')
  if (e.altKey && e.key === 'ArrowUp') {
    e.preventDefault()
    choose(active.value)
    closeList()
  } else if (intent) {
    e.preventDefault()
    move(intent)
  } else if (e.key === 'PageDown' || e.key === 'PageUp') {
    e.preventDefault()
    move(e.key === 'PageDown' ? 'page-down' : 'page-up')
  } else if (e.key === 'Enter' || (e.key === ' ' && !typeaheadActive)) {
    e.preventDefault()
    choose(active.value)
  } else if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    closeList()
  } else if (e.key === 'Tab') {
    if (!props.multiple && active.value >= 0) choose(active.value)
    closeList(false)
  } else if (isTypeaheadKey(e)) {
    typeaheadActive = true
    clearTimeout(typeaheadTimer)
    typeaheadTimer = setTimeout(() => (typeaheadActive = false), 500)
    const i = typeahead.search(e.key, opts.value.map((o) => o.label), active.value, disabledAt)
    if (i >= 0) setActive(i)
  }
}
let typeaheadActive = false
let typeaheadTimer: ReturnType<typeof setTimeout> | undefined

function onComboboxClick() {
  if (open.value) closeList()
  else openList()
}

function onPopoverClose(reason: string) {
  open.value = false
  typeahead.reset()
  if (reason === 'esc') void nextTick(() => combobox.value?.focus({ preventScroll: true }))
}

// In sheet mode focus lives on the listbox inside the dialog.
watch([open, asSheet], async ([isOpen, sheet]) => {
  if (isOpen && sheet) {
    await nextTick()
    await nextTick()
    listbox.value?.focus({ preventScroll: true })
  }
})

const attrs = useAttrs()
/** User attributes first, internal ARIA last (role, aria-controls… stay authoritative). */
const comboAttrs = computed((): HTMLAttributes => ({
  ...attrs,
  class: undefined,
  style: undefined,
  role: 'combobox',
  tabindex: props.disabled ? -1 : 0,
  'aria-haspopup': 'listbox',
  'aria-expanded': open.value ? 'true' : 'false',
  // Only while the popup is rendered: a reference to a missing element is an ARIA error.
  'aria-controls': open.value ? ids.listbox : undefined,
  'aria-activedescendant': open.value && !asSheet.value && active.value >= 0 ? optionId(active.value) : undefined,
  'aria-labelledby': props.label ? `${ids.label} ${uid}-value` : undefined,
  // Merge rather than replace a user-supplied description.
  'aria-describedby': [attrs['aria-describedby'] as string | undefined, supportText.value ? ids.support : undefined].filter(Boolean).join(' ') || undefined,
  'aria-invalid': hasError.value ? 'true' : undefined,
  'aria-required': props.required ? 'true' : undefined,
  'aria-readonly': props.readonly ? 'true' : undefined,
  'aria-disabled': props.disabled ? 'true' : undefined,
  'aria-busy': props.loading ? 'true' : undefined,
}))

defineExpose({ open: () => openList(), close: () => closeList(), focus: () => combobox.value?.focus() })
</script>

<template>
  <div
    v-bind="densityAttrs(density)"
    :class="[
      'wk-field',
      'wk-select',
      ...fieldGlass.classes.value,
      { [`wk-field--${size}`]: size !== 'md' },
      {
        'wk-field--focused': focused || open,
        'wk-field--floated': floated,
        'wk-field--error': hasError,
        'wk-field--disabled': disabled,
        'wk-field--readonly': readonly && !disabled,
        'wk-field--loading': loading,
        'wk-field--has-label': !!label,
        'wk-select--open': open,
      },
      $attrs.class,
    ]"
    :style="($attrs.style as any)"
  >
    <WPopover
      :open="open && !asSheet"
      role="presentation"
      :placement="'bottom-start'"
      :offset="4"
      match-width
      :auto-focus="false"
      :surface-class="['wk-select__popover', { 'wk-select__popover--glass': fieldGlass.tint.value, 'wk-select__popover--glass-dark': fieldGlass.tint.value === 'dark' }]"
      :glass="false"
      :activator-props="{}"
      @close="onPopoverClose"
    >
      <template #activator>
        <div
          ref="combobox"
          v-bind="comboAttrs"
          v-on="fieldGlass.pointer"
          class="wk-field__container wk-select__trigger"
          @click="onComboboxClick"
          @keydown="onKeydown"
          @focus="focused = true"
          @blur="focused = false"
        >
          <WGlass v-if="fieldGlass.tint.value" v-bind="fieldGlass.layer.value" />
          <span v-if="$slots.leading" class="wk-field__icon wk-field__icon--leading"><slot name="leading" /></span>
          <div class="wk-field__body">
            <span v-if="label" :id="ids.label" class="wk-field__label">
              {{ label }}<span v-if="required" class="wk-field__required" aria-hidden="true">*</span>
            </span>
            <!-- Invisible copy: the absolutely positioned label adds no intrinsic width, so in
                 shrink-to-fit layouts the field would collapse to its value and truncate the label. -->
            <span v-if="label" class="wk-field__sizer" aria-hidden="true">{{ label }}{{ required ? ' *' : '' }}</span>
            <div class="wk-field__row">
              <span :id="`${uid}-value`" :class="['wk-field__input', 'wk-select__value', { 'wk-select__value--placeholder': !display }]">
                {{ display || placeholder || '\u00a0' }}
              </span>
            </div>
          </div>
          <WSpinner v-if="loading" class="wk-field__spinner" :size="20" />
          <span class="wk-field__icon wk-field__icon--trailing wk-select__chevron" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="m12 15.4-6-6L7.4 8l4.6 4.6L16.6 8 18 9.4Z" fill="currentColor" /></svg>
          </span>
          <fieldset v-if="fieldGlass.outlined.value" class="wk-field__outline" aria-hidden="true">
            <legend class="wk-field__notch"><span v-if="label">{{ label }}{{ required ? ' *' : '' }}</span></legend>
          </fieldset>
        </div>
      </template>
      <ul
        :id="ids.listbox"
        ref="popList"
        class="wk-select__list"
        role="listbox"
        :aria-label="label"
        :aria-multiselectable="multiple ? 'true' : undefined"
      >
        <li v-if="virt.range.value.before" class="wk-select__spacer" role="presentation" :style="{ blockSize: `${virt.range.value.before}px` }" />
        <li
          v-for="{ o, i } in visible"
          :id="optionId(i)"
          :key="o.value"
          role="option"
          :aria-setsize="isVirtual ? opts.length : undefined"
          :aria-posinset="isVirtual ? i + 1 : undefined"
          :class="['wk-select__option', { 'wk-select__option--active': i === active }]"
          :aria-selected="isSelected(o) ? 'true' : 'false'"
          :aria-disabled="o.disabled ? 'true' : undefined"
          @pointerdown.prevent
          @click="choose(i)"
          @pointermove="!o.disabled && (active = i)"
        >
          <slot name="option" :option="o" :selected="isSelected(o)">
            <span class="wk-select__check" aria-hidden="true">
              <svg v-if="isSelected(o)" viewBox="0 0 24 24"><path d="M9.55 18 3.85 12.3l1.43-1.43 4.27 4.28 9.17-9.18 1.43 1.43Z" fill="currentColor" /></svg>
            </span>
            <span class="wk-select__text">
              <span class="wk-select__option-label">{{ o.label }}</span>
              <span v-if="o.description" class="wk-select__option-desc">{{ o.description }}</span>
            </span>
          </slot>
        </li>
        <li v-if="virt.range.value.after" class="wk-select__spacer" role="presentation" :style="{ blockSize: `${virt.range.value.after}px` }" />
      </ul>
    </WPopover>

    <!-- Always rendered so the live region exists before the first error (see WTextField). -->
    <div :id="ids.support" :class="['wk-field__support', { 'wk-field__support--empty': !supportText }]">
      <span class="wk-field__support-text" aria-live="polite">{{ supportText }}</span>
    </div>
    <template v-if="name">
      <input v-for="v in selectedValues" :key="v" type="hidden" :name="name" :value="v" />
      <!-- Like a native single <select> (and WCombobox): an empty selection still submits the field. -->
      <input v-if="!multiple && !selectedValues.length" type="hidden" :name="name" value="" />
    </template>

    <WDialog v-if="asSheet" :open="open" sheet="always" :title="label" hide-close @update:open="(v: boolean) => !v && closeList()">
      <ul
        :id="ids.listbox"
        ref="listbox"
        class="wk-select__list wk-select__list--sheet"
        role="listbox"
        tabindex="0"
        :aria-label="label"
        :aria-multiselectable="multiple ? 'true' : undefined"
        :aria-activedescendant="active >= 0 ? optionId(active) : undefined"
        @keydown="onKeydown"
      >
        <li v-if="virt.range.value.before" class="wk-select__spacer" role="presentation" :style="{ blockSize: `${virt.range.value.before}px` }" />
        <li
          v-for="{ o, i } in visible"
          :id="optionId(i)"
          :key="o.value"
          role="option"
          :aria-setsize="isVirtual ? opts.length : undefined"
          :aria-posinset="isVirtual ? i + 1 : undefined"
          :class="['wk-select__option', { 'wk-select__option--active': i === active }]"
          :aria-selected="isSelected(o) ? 'true' : 'false'"
          :aria-disabled="o.disabled ? 'true' : undefined"
          @click="choose(i)"
        >
          <!-- Same custom content as the popover list: the sheet is the phone layout of the same field. -->
          <slot name="option" :option="o" :selected="isSelected(o)">
            <span class="wk-select__check" aria-hidden="true">
              <svg v-if="isSelected(o)" viewBox="0 0 24 24"><path d="M9.55 18 3.85 12.3l1.43-1.43 4.27 4.28 9.17-9.18 1.43 1.43Z" fill="currentColor" /></svg>
            </span>
            <span class="wk-select__text">
              <span class="wk-select__option-label">{{ o.label }}</span>
              <span v-if="o.description" class="wk-select__option-desc">{{ o.description }}</span>
            </span>
          </slot>
        </li>
        <li v-if="virt.range.value.after" class="wk-select__spacer" role="presentation" :style="{ blockSize: `${virt.range.value.after}px` }" />
      </ul>
      <template v-if="multiple" #actions><button type="button" class="wk-select__done" @click="closeList()">{{ labels.done ?? 'Done' }}</button></template>
    </WDialog>
  </div>
</template>
