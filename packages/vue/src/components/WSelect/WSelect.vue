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
import '../../styles/field.css'
import { createTypeahead, findEnabledIndex, isTypeaheadKey, navigationIntent } from '@wavekit/core'
import { computed, nextTick, ref, useId, watch, type HTMLAttributes } from 'vue'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'
import WDialog from '../WDialog/WDialog.vue'
import WPopover from '../WPopover/WPopover.vue'
import type { SelectOption, SelectValue } from './types.ts'

defineOptions({ name: 'WSelect' })

const props = withDefaults(
  defineProps<{
    options: Array<SelectOption | string>
    label?: string
    placeholder?: string
    variant?: 'filled' | 'outlined'
    multiple?: boolean
    helper?: string
    error?: string | boolean
    disabled?: boolean
    required?: boolean
    name?: string
    sheet?: 'auto' | 'always' | 'never'
    /** Separator used to display multiple values. */
    separator?: string
  }>(),
  { variant: 'filled', sheet: 'auto', separator: ', ', label: undefined, placeholder: undefined, helper: undefined, error: undefined, name: undefined },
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
const sizeClass = useWindowSizeClass()
const asSheet = computed(() => props.sheet === 'always' || (props.sheet === 'auto' && sizeClass.value === 'compact'))
const typeahead = createTypeahead()

const opts = computed<SelectOption[]>(() => props.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)))
const disabledAt = (i: number) => Boolean(opts.value[i]?.disabled)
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
const supportText = computed(() => (typeof props.error === 'string' && props.error ? props.error : props.helper))

function firstSelectedIndex(): number {
  const i = opts.value.findIndex(isSelected)
  return i >= 0 ? i : findEnabledIndex(disabledAt, opts.value.length, -1, 1)
}

function setActive(i: number) {
  active.value = i
  void nextTick(() => {
    const el = document.getElementById(optionId(i))
    el?.scrollIntoView?.({ block: 'nearest' })
  })
}

function openList(at?: 'first' | 'last') {
  if (props.disabled || open.value) return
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
  model.value = next
  emit('change', next)
  active.value = i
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
    } else if (isTypeaheadKey(e) && !props.multiple) {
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
  if (reason === 'escape') void nextTick(() => combobox.value?.focus({ preventScroll: true }))
}

// In sheet mode focus lives on the listbox inside the dialog.
watch([open, asSheet], async ([isOpen, sheet]) => {
  if (isOpen && sheet) {
    await nextTick()
    await nextTick()
    listbox.value?.focus({ preventScroll: true })
  }
})

const comboAttrs = computed((): HTMLAttributes => ({
  role: 'combobox',
  tabindex: props.disabled ? -1 : 0,
  'aria-haspopup': 'listbox',
  'aria-expanded': open.value ? 'true' : 'false',
  'aria-controls': ids.listbox,
  'aria-activedescendant': open.value && !asSheet.value && active.value >= 0 ? optionId(active.value) : undefined,
  'aria-labelledby': props.label ? `${ids.label} ${uid}-value` : undefined,
  'aria-describedby': supportText.value ? ids.support : undefined,
  'aria-invalid': hasError.value ? 'true' : undefined,
  'aria-required': props.required ? 'true' : undefined,
  'aria-disabled': props.disabled ? 'true' : undefined,
}))

defineExpose({ open: () => openList(), close: () => closeList(), focus: () => combobox.value?.focus() })
</script>

<template>
  <div
    :class="[
      'wk-field',
      'wk-select',
      `wk-field--${variant}`,
      {
        'wk-field--focused': focused || open,
        'wk-field--floated': floated,
        'wk-field--error': hasError,
        'wk-field--disabled': disabled,
        'wk-field--has-label': !!label,
        'wk-select--open': open,
      },
    ]"
  >
    <WPopover
      :open="open && !asSheet"
      role="presentation"
      :placement="'bottom-start'"
      :offset="4"
      match-width
      :auto-focus="false"
      surface-class="wk-select__popover"
      :activator-props="{}"
      @close="onPopoverClose"
    >
      <template #activator>
        <div
          ref="combobox"
          v-bind="comboAttrs"
          class="wk-field__container wk-select__trigger"
          @click="onComboboxClick"
          @keydown="onKeydown"
          @focus="focused = true"
          @blur="focused = false"
        >
          <span v-if="$slots.leading" class="wk-field__icon wk-field__icon--leading"><slot name="leading" /></span>
          <div class="wk-field__body">
            <span v-if="label" :id="ids.label" class="wk-field__label">
              {{ label }}<span v-if="required" class="wk-field__required" aria-hidden="true">*</span>
            </span>
            <div class="wk-field__row">
              <span :id="`${uid}-value`" :class="['wk-field__input', 'wk-select__value', { 'wk-select__value--placeholder': !display }]">
                {{ display || placeholder || '\u00a0' }}
              </span>
            </div>
          </div>
          <span class="wk-field__icon wk-field__icon--trailing wk-select__chevron" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="m12 15.4-6-6L7.4 8l4.6 4.6L16.6 8 18 9.4Z" fill="currentColor" /></svg>
          </span>
          <fieldset v-if="variant === 'outlined'" class="wk-field__outline" aria-hidden="true">
            <legend class="wk-field__notch"><span v-if="label">{{ label }}{{ required ? ' *' : '' }}</span></legend>
          </fieldset>
        </div>
      </template>
      <ul :id="ids.listbox" class="wk-select__list" role="listbox" :aria-label="label" :aria-multiselectable="multiple ? 'true' : undefined">
        <li
          v-for="(o, i) in opts"
          :id="optionId(i)"
          :key="o.value"
          role="option"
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
      </ul>
    </WPopover>

    <div v-if="supportText" :id="ids.support" class="wk-field__support">
      <span class="wk-field__support-text" aria-live="polite">{{ supportText }}</span>
    </div>
    <template v-if="name">
      <input v-for="v in selectedValues" :key="v" type="hidden" :name="name" :value="v" />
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
        <li
          v-for="(o, i) in opts"
          :id="optionId(i)"
          :key="o.value"
          role="option"
          :class="['wk-select__option', { 'wk-select__option--active': i === active }]"
          :aria-selected="isSelected(o) ? 'true' : 'false'"
          :aria-disabled="o.disabled ? 'true' : undefined"
          @click="choose(i)"
        >
          <span class="wk-select__check" aria-hidden="true">
            <svg v-if="isSelected(o)" viewBox="0 0 24 24"><path d="M9.55 18 3.85 12.3l1.43-1.43 4.27 4.28 9.17-9.18 1.43 1.43Z" fill="currentColor" /></svg>
          </span>
          <span class="wk-select__text">
            <span class="wk-select__option-label">{{ o.label }}</span>
            <span v-if="o.description" class="wk-select__option-desc">{{ o.description }}</span>
          </span>
        </li>
      </ul>
      <template v-if="multiple" #actions><button type="button" class="wk-select__done" @click="closeList()">Done</button></template>
    </WDialog>
  </div>
</template>

<style>
@layer wavekit.components {
  .wk-select .wk-popover-anchor { display: flex; }
  .wk-select__trigger { cursor: pointer; outline: none; user-select: none; -webkit-tap-highlight-color: transparent; }
  .wk-field--disabled .wk-select__trigger { cursor: not-allowed; }
  .wk-select__value { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .wk-select__value--placeholder { color: var(--wk-color-on-surface-variant); }
  .wk-select__chevron svg { transition: transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial); }
  .wk-select--open .wk-select__chevron svg { transform: rotate(180deg); }

  .wk-select__popover { padding-block: 8px; max-inline-size: none; }
  .wk-select__list { margin: 0; padding: 0; list-style: none; outline: none; }
  .wk-select__list--sheet { margin-inline: -24px; }
  .wk-select__list--sheet:focus-visible .wk-select__option--active { outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color); outline-offset: -3px; }
  .wk-select__option {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    min-block-size: 48px;
    padding: 6px 16px 6px 12px;
    color: var(--wk-color-on-surface);
    font-size: var(--wk-type-body-lg-size);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  @media (pointer: fine) { .wk-select__popover .wk-select__option { min-block-size: 40px; font-size: var(--wk-type-body-md-size); } }
  .wk-select__list--sheet .wk-select__option { min-block-size: 56px; padding-inline: 24px; }
  .wk-select__option::before { content: ''; position: absolute; inset: 0; background-color: var(--wk-color-on-surface); opacity: 0; transition: opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects); }
  .wk-select__option--active::before { opacity: var(--wk-state-hover); }
  .wk-select__option:active::before { opacity: var(--wk-state-pressed); }
  .wk-select__option[aria-selected='true'] { color: var(--wk-color-primary); background-color: color-mix(in oklab, var(--wk-color-secondary-container) 60%, transparent); }
  .wk-select__option[aria-disabled='true'] { opacity: 0.38; cursor: not-allowed; }
  .wk-select__check { display: inline-flex; inline-size: 24px; block-size: 24px; flex: none; }
  .wk-select__check svg { inline-size: 24px; block-size: 24px; animation: wk-scale-in var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial); }
  .wk-select__text { display: flex; flex-direction: column; min-inline-size: 0; }
  .wk-select__option-desc { color: var(--wk-color-on-surface-variant); font-size: var(--wk-type-body-sm-size); }
  .wk-select__done {
    min-block-size: 40px; padding-inline: 24px; border: 0; border-radius: var(--wk-radius-full);
    background: var(--wk-color-primary); color: var(--wk-color-on-primary); font: inherit; font-weight: 500; cursor: pointer;
  }
}
</style>
