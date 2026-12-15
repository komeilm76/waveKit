<script setup lang="ts" generic="M extends SelectValue | SelectValue[] | null = SelectValue | null">
/**
 * WCombobox — editable combobox with list autocomplete (WAI-ARIA APG "combobox with
 * listbox popup, list autocomplete with automatic selection").
 *
 *  - Typing filters with accent- and case-insensitive, *ranked* matching (exact > prefix >
 *    word prefix > substring) and bolds what matched. The best match is highlighted, so
 *    Enter accepts it — fast for keyboard users, obvious for everyone else.
 *  - Opening with a value shows the *whole* list (not just the current label's matches).
 *  - ↓ / ↑ move, Alt+↓ opens, Enter selects, Esc closes — or, when closed, cancels the edit.
 *    Home / End stay with the text caret, as users expect in a text field.
 *  - Blur commits: free text with `allowCustom`, otherwise the text reverts to the selection.
 *  - The result count is announced through a polite live region.
 *  - Server-side search: `:filter="false"` + `@search` (debounced) + `loading`.
 *  - Long lists are virtualised; the active row is always rendered for aria-activedescendant.
 *  - `multiple`: the value is an array shown as input chips inside the field. Choosing toggles an
 *    option, clears the text and keeps the list open (`aria-multiselectable`). Backspace in an
 *    empty field or ← at the start moves to the chips; ←/→ walk them, Backspace/Delete removes,
 *    Esc returns to the text. With `allowCustom`, Enter turns free text into a chip (tags input).
 *    Additions and removals are announced; the selection is the input's description.
 *  - `readonly`: the text can be focused, selected and copied; nothing opens or changes.
 *  - Generic over the model type, so `v-model` keeps your ref's type (`string | null` or `string[]`).
 */
import { filterByText, findEnabledIndex, highlightSegments, type TextMatch } from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useVirtualList } from '../../composables/useVirtualList.ts'
import WChip from '../WChip/WChip.vue'
import WPopover from '../WPopover/WPopover.vue'
import WSpinner from '../WSpinner/WSpinner.vue'
import type { SelectOption, SelectValue } from '../WSelect/types.ts'
import { joinIds } from '../../utils/ids.ts'
import { densityAttrs, type Density } from '../../utils/density.ts'
import { useFieldGlass, type FieldSize, type FieldVariant } from '../../utils/field.ts'
import type { GlassPreference } from '../../context.ts'
import WGlass from '../WGlass/WGlass.vue'

defineOptions({ name: 'WCombobox', inheritAttrs: false })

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
    helper?: string
    error?: string | boolean
    disabled?: boolean
    /** Focusable, selectable and submitted, but not editable: the list does not open, there is no
     * clear button and chips cannot be removed. */
    readonly?: boolean
    required?: boolean
    name?: string
    /** Accept text that matches no option (the text becomes the value). */
    allowCustom?: boolean
    /** Filter client-side (default). `false` = options are already filtered (server search). */
    filter?: boolean
    loading?: boolean
    clearable?: boolean
    noResultsText?: string
    loadingText?: string
    clearLabel?: string
    /** Text announced to screen readers when the result count changes. */
    resultsText?: (count: number) => string
    /** Debounce for the `search` event (ms). */
    searchDebounce?: number
    virtual?: boolean | 'auto'
    /** Select several options; the model is an array shown as chips. */
    multiple?: boolean
    /** Accessible name of a chip's remove button (multiple). */
    removeLabel?: (label: string) => string
    /** Announcement when an option is added or removed (multiple). */
    selectionChangeText?: (label: string, added: boolean) => string
    /** Description of the current selection for the input (multiple). */
    selectionText?: (labels: string[]) => string
  }>(),
  {
    variant: 'filled',
    glass: undefined,
    size: 'md',
    filter: true,
    clearable: true,
    noResultsText: 'No results',
    loadingText: 'Loading…',
    clearLabel: 'Clear',
    resultsText: (n: number) => (n === 1 ? '1 result available' : `${n} results available`),
    searchDebounce: 200,
    virtual: 'auto',
    label: undefined,
    placeholder: undefined,
    helper: undefined,
    error: undefined,
    name: undefined,
    removeLabel: (label: string) => `Remove ${label}`,
    selectionChangeText: (label: string, added: boolean) => `${label} ${added ? 'added' : 'removed'}`,
    selectionText: (labels: string[]) => (labels.length ? `Selected: ${labels.join(', ')}` : ''),
  },
)
const model = defineModel<M>({ default: null as never })
const query = defineModel<string>('query', { default: '' })
const emit = defineEmits<{ change: [value: M]; search: [query: string] }>()
defineSlots<{ option?: (p: { option: SelectOption; match: TextMatch | null }) => unknown; leading?: () => unknown }>()

const uid = useId()
const ids = { input: `wk-cb-input-${uid}`, listbox: `wk-cb-listbox-${uid}`, support: `wk-cb-support-${uid}`, selection: `wk-cb-selection-${uid}` }
const optionId = (i: number) => `wk-cb-opt-${uid}-${i}`

const input = ref<HTMLInputElement | null>(null)
const list = ref<HTMLElement | null>(null)
const open = ref(false)
const focused = ref(false)
const active = ref(-1)
/** True once the user has typed since the last selection — controls filtering. */
const dirty = ref(false)

const opts = computed<SelectOption[]>(() => props.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)))
const selected = computed(() => (props.multiple ? null : (opts.value.find((o) => o.value === model.value) ?? null)))
/** Multiple: the selected values (tolerates a non-array model). */
const values = computed<SelectValue[]>(() => (Array.isArray(model.value) ? model.value : []))
/** Multiple: chips in selection order; custom values (allowCustom) show their text. */
const chips = computed(() => values.value.map((v) => opts.value.find((o) => o.value === v) ?? { value: v, label: String(v) }))
const isSelected = (v: SelectValue) => (props.multiple ? values.value.includes(v) : model.value === v)
/** Writes the model. The defineModel ref is stale right after a write, so callers use the argument. */
function setModel(v: SelectValue | SelectValue[] | null) {
  model.value = v as M
  emit('change', v as M)
}
const results = computed(() => {
  if (!props.filter || !dirty.value) return opts.value.map((o, index) => ({ item: o, index, match: null as TextMatch | null }))
  return filterByText(opts.value, query.value, (o) => o.label)
})
const disabledAt = (i: number) => Boolean(results.value[i]?.item.disabled)

// Keep the text in sync with an externally changed value (single mode: the text *is* the value).
watch(
  () => model.value,
  () => {
    if (!props.multiple && !dirty.value) query.value = selected.value?.label ?? (props.allowCustom && model.value != null ? String(model.value) : '')
  },
  { immediate: true },
)

const isVirtual = computed(() => props.virtual === true || (props.virtual === 'auto' && results.value.length > 100))
const virt = useVirtualList({ enabled: isVirtual, count: () => results.value.length, list })
const visible = computed(() => {
  const { start, end } = virt.range.value
  return results.value.slice(start, end).map((r, k) => ({ ...r, i: start + k }))
})

const showEmpty = computed(() => dirty.value && !props.loading && results.value.length === 0 && !props.allowCustom && query.value.trim() !== '')
const popupOpen = computed(() => open.value && (results.value.length > 0 || props.loading || showEmpty.value))
const floated = computed(() => focused.value || query.value !== '' || Boolean(props.placeholder) || values.value.length > 0)
const hasError = computed(() => Boolean(props.error))
const fieldGlass = useFieldGlass(
  () => props.glass,
  () => props.variant,
  () => props.size,
  () => ({ error: hasError.value, focused: focused.value || open.value, locked: props.disabled || props.readonly }),
)
const supportText = computed(() => (typeof props.error === 'string' && props.error ? props.error : props.helper))

/* live region: announce result counts (debounced so typing doesn't spam) */
const announcement = ref('')
let announceTimer: ReturnType<typeof setTimeout> | undefined
watch([() => results.value.length, popupOpen], ([n, isOpen]) => {
  clearTimeout(announceTimer)
  if (!isOpen || !dirty.value) return
  announceTimer = setTimeout(() => (announcement.value = props.loading ? props.loadingText : props.resultsText(n)), 400)
})

/* search event (server-side filtering) */
let searchTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => {
  clearTimeout(searchTimer)
  clearTimeout(announceTimer)
})

function announce(text: string) {
  clearTimeout(announceTimer)
  announcement.value = text
}

function setActive(i: number) {
  active.value = i
  if (i >= 0) {
    virt.reveal(i)
    void nextTick(() => virt.reveal(i))
  }
}
function first() {
  return findEnabledIndex(disabledAt, results.value.length, -1, 1)
}
function openList(at: 'selected' | 'first' | 'last' | 'none' = 'selected') {
  if (props.disabled || props.readonly) return
  open.value = true
  const n = results.value.length
  if (at === 'none') return setActive(-1)
  if (at === 'last') return setActive(findEnabledIndex(disabledAt, n, n, -1))
  const sel = results.value.findIndex((r) => isSelected(r.item.value))
  setActive(at === 'selected' && sel >= 0 ? sel : first())
}
function closeList() {
  open.value = false
  active.value = -1
}

function choose(i: number) {
  const r = results.value[i]
  if (!r || r.item.disabled) return
  if (props.multiple) return toggle(r.item)
  // Picking the option that is already selected is not a change (as in WSelect / a native select).
  if (r.item.value !== model.value) setModel(r.item.value)
  query.value = r.item.label
  dirty.value = false
  closeList()
}
/** Multiple: adds or removes an option, clears the text and keeps the list open on it. */
function toggle(item: SelectOption) {
  const added = !values.value.includes(item.value)
  setModel(added ? [...values.value, item.value] : values.value.filter((v) => v !== item.value))
  announce(props.selectionChangeText(item.label, added))
  query.value = ''
  dirty.value = false
  // The list is unfiltered again: keep the highlight on the option that was just toggled.
  void nextTick(() => setActive(results.value.findIndex((r) => r.item.value === item.value)))
}
function removeChip(index: number) {
  const chip = chips.value[index]
  if (!chip || props.disabled || props.readonly) return
  setModel(values.value.filter((v) => v !== chip.value))
  announce(props.selectionChangeText(chip.label, false))
  // Focus stays in the widget: the previous chip, else the next one, else the text field.
  void nextTick(() => focusChip(Math.min(index, values.value.length - 1) === -1 ? -1 : Math.max(0, index - 1)))
}
function commitText(fromBlur = false) {
  if (!dirty.value) return
  const text = query.value.trim()
  if (props.multiple) return commitMultipleText(text, fromBlur)
  const exact = opts.value.find((o) => o.label.toLocaleLowerCase() === text.toLocaleLowerCase() && !o.disabled)
  // Only real changes are written: retyping the current label (and leaving) is not a change.
  const commit = (v: SelectValue | null) => v !== model.value && setModel(v)
  if (exact) {
    commit(exact.value)
    query.value = exact.label
  } else if (props.allowCustom) {
    commit(text === '' ? null : text)
  } else if (text === '') {
    commit(null)
  } else {
    query.value = selected.value?.label ?? '' // revert: free text not allowed
  }
  dirty.value = false
}
/** Multiple: Enter / blur with typed text adds the matching option, or the text itself with allowCustom. */
function commitMultipleText(text: string, fromBlur: boolean) {
  const exact = opts.value.find((o) => o.label.toLocaleLowerCase() === text.toLocaleLowerCase() && !o.disabled)
  if (exact && !values.value.includes(exact.value)) toggle(exact)
  else if (!exact && props.allowCustom && text !== '' && !values.value.includes(text)) toggle({ value: text, label: text })
  else if (fromBlur || text === '') {
    query.value = '' // nothing to add: drop the unfinished text when leaving
    dirty.value = false
  }
}
function clear() {
  setModel(props.multiple ? [] : null)
  query.value = ''
  dirty.value = false
  input.value?.focus()
}

/* chips (multiple): reachable from the text field with Backspace / ←, not separate tab stops */
const chipRow = ref<HTMLElement | null>(null)
function chipEls(): HTMLElement[] {
  return [...(chipRow.value?.querySelectorAll<HTMLElement>('.wk-chip__action') ?? [])]
}
/** Focuses chip `index`; -1 (or past the end) focuses the text field. */
function focusChip(index: number) {
  const el = index >= 0 ? chipEls()[index] : undefined
  ;(el ?? input.value)?.focus()
}
/** Fall-through attributes for a chip's action button (WChip routes them there): not a tab stop,
 * plus the chip-row keyboard handling. */
const chipActionAttrs = (index: number): Record<string, unknown> => ({
  tabindex: -1,
  onKeydown: (e: KeyboardEvent) => onChipKeydown(index, e),
})
function onChipKeydown(index: number, e: KeyboardEvent) {
  const rtl = getComputedStyle(e.currentTarget as HTMLElement).direction === 'rtl'
  const back = rtl ? 'ArrowRight' : 'ArrowLeft'
  const forward = rtl ? 'ArrowLeft' : 'ArrowRight'
  if (e.key === back) {
    e.preventDefault()
    focusChip(Math.max(0, index - 1))
  } else if (e.key === forward) {
    e.preventDefault()
    focusChip(index + 1 < chips.value.length ? index + 1 : -1)
  } else if (e.key === 'Escape' || (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey)) {
    // Esc, or typing a character, goes back to the text field (the character is not lost: the
    // keydown's default is not prevented, so it lands in the newly focused input).
    focusChip(-1)
  }
}

function onInput(e: Event) {
  query.value = (e.target as HTMLInputElement).value
  dirty.value = true
  open.value = true
  setActive(props.allowCustom && !results.value.length ? -1 : first())
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => emit('search', query.value), props.searchDebounce)
}

function move(step: 1 | -1) {
  const n = results.value.length
  setActive(findEnabledIndex(disabledAt, n, active.value < 0 && step === -1 ? n : active.value, step))
}

function onKeydown(e: KeyboardEvent) {
  // While an input method composes (Chinese, Japanese, Korean…), Enter confirms the text and Esc
  // cancels it — they must not pick an option or close the list.
  if (props.disabled || props.readonly || e.isComposing) return
  if (props.multiple && chips.value.length) {
    const el = e.target as HTMLInputElement
    const atStart = el.selectionStart === 0 && el.selectionEnd === 0
    const back = getComputedStyle(el).direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft'
    if ((e.key === 'Backspace' && query.value === '') || (e.key === back && atStart)) {
      e.preventDefault()
      closeList()
      return focusChip(chips.value.length - 1)
    }
  }
  switch (e.key) {
    case 'ArrowDown':
      e.preventDefault()
      if (!open.value) openList(e.altKey ? 'none' : 'selected')
      else move(1)
      break
    case 'ArrowUp':
      e.preventDefault()
      if (!open.value) openList('last')
      else move(-1)
      break
    case 'Enter':
      if (popupOpen.value && active.value >= 0) {
        e.preventDefault() // don't submit the form while picking
        choose(active.value)
      } else if (dirty.value) {
        if (open.value) e.preventDefault()
        commitText()
        closeList()
      }
      break
    case 'Escape':
      if (open.value) {
        e.preventDefault()
        e.stopPropagation()
        closeList()
      } else if (dirty.value) {
        e.preventDefault()
        query.value = selected.value?.label ?? ''
        dirty.value = false
      }
      break
    case 'Tab':
      if (!props.multiple && popupOpen.value && dirty.value && active.value >= 0 && !props.allowCustom) choose(active.value)
      closeList()
      break
  }
}

function onFocusOut(e: FocusEvent) {
  const to = e.relatedTarget as Node | null
  const root = e.currentTarget as HTMLElement
  if (to && (root.contains(to) || list.value?.contains(to))) return
  focused.value = false
  commitText(true)
  closeList()
}

function onPopoverClose() {
  closeList()
}

const selectionDescription = computed(() => (props.multiple ? props.selectionText(chips.value.map((c) => c.label)) : ''))
function onContainerClick(e: MouseEvent) {
  if ((e.target as Element).closest('.wk-chip')) return // chips handle their own clicks
  input.value?.focus()
}

const inputAttrs = computed(() => ({
  role: 'combobox',
  'aria-autocomplete': 'list' as const,
  'aria-expanded': popupOpen.value ? ('true' as const) : ('false' as const),
  // Only while the popup is rendered: a reference to a missing element is an ARIA error.
  'aria-controls': popupOpen.value ? ids.listbox : undefined,
  'aria-activedescendant': popupOpen.value && active.value >= 0 ? optionId(active.value) : undefined,
  'aria-invalid': hasError.value ? ('true' as const) : undefined,
}))

defineExpose({ focus: () => input.value?.focus(), open: () => openList(), close: closeList })
</script>

<template>
  <div
    v-bind="densityAttrs(density)"
    :class="[
      'wk-field',
      'wk-combobox',
      ...fieldGlass.classes.value,
      { [`wk-field--${size}`]: size !== 'md' },
      {
        'wk-field--focused': focused,
        'wk-field--floated': floated,
        'wk-field--error': hasError,
        'wk-field--disabled': disabled,
        'wk-field--readonly': readonly && !disabled,
        'wk-field--loading': loading,
        'wk-field--has-label': !!label,
        'wk-combobox--open': popupOpen,
        'wk-combobox--multiple': multiple,
        'wk-combobox--has-chips': chips.length > 0,
      },
      $attrs.class,
    ]"
    :style="($attrs.style as any)"
    @focusout="onFocusOut"
  >
    <WPopover
      :open="popupOpen"
      role="presentation"
      placement="bottom-start"
      :offset="4"
      match-width
      :auto-focus="false"
      :surface-class="['wk-select__popover', { 'wk-select__popover--glass': fieldGlass.tint.value, 'wk-select__popover--glass-dark': fieldGlass.tint.value === 'dark' }]"
      :glass="false"
      @close="onPopoverClose"
    >
      <template #activator>
        <div v-on="fieldGlass.pointer" class="wk-field__container" @click="onContainerClick">
          <WGlass v-if="fieldGlass.tint.value" v-bind="fieldGlass.layer.value" />
          <span v-if="$slots.leading" class="wk-field__icon wk-field__icon--leading"><slot name="leading" /></span>
          <div class="wk-field__body">
            <label v-if="label" class="wk-field__label" :for="($attrs.id as string | undefined) || ids.input">
              {{ label }}<span v-if="required" class="wk-field__required" aria-hidden="true">*</span>
            </label>
            <div class="wk-field__row">
              <span v-if="multiple && chips.length" ref="chipRow" class="wk-combobox__chips">
                <WChip
                  v-for="(chip, k) in chips"
                  :key="chip.value"
                  :variant="readonly ? 'assist' : 'input'"
                  :size="size"
                  :label="chip.label"
                  :disabled="disabled"
                  :remove-label="removeLabel(chip.label)"
                  v-bind="chipActionAttrs(k)"
                  @remove="removeChip(k)"
                />
              </span>
              <input
                ref="input"
                v-bind="{ ...$attrs, class: undefined, style: undefined, ...inputAttrs }"
                :id="($attrs.id as string | undefined) || ids.input"
                :aria-describedby="joinIds($attrs['aria-describedby'], supportText ? ids.support : '', selectionDescription ? ids.selection : '')"
                class="wk-field__input"
                type="text"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                :value="query"
                :placeholder="placeholder"
                :disabled="disabled"
                :readonly="readonly"
                :required="required"
                @input="onInput"
                @keydown="onKeydown"
                @focus="focused = true"
                @click="!open && openList()"
              />
            </div>
          </div>
          <WSpinner v-if="loading" class="wk-combobox__spinner" :size="20" />
          <button
            v-if="clearable && (query || chips.length) && !disabled && !readonly"
            type="button"
            class="wk-field__action"
            tabindex="-1"
            :aria-label="clearLabel"
            @pointerdown.prevent
            @click.stop="clear"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" />
            </svg>
          </button>
          <span class="wk-field__icon wk-field__icon--trailing wk-select__chevron" aria-hidden="true" @pointerdown.prevent @click.stop="popupOpen ? closeList() : (input?.focus(), openList())">
            <svg viewBox="0 0 24 24"><path d="m12 15.4-6-6L7.4 8l4.6 4.6L16.6 8 18 9.4Z" fill="currentColor" /></svg>
          </span>
          <fieldset v-if="fieldGlass.outlined.value" class="wk-field__outline" aria-hidden="true">
            <legend class="wk-field__notch"><span v-if="label">{{ label }}{{ required ? ' *' : '' }}</span></legend>
          </fieldset>
        </div>
      </template>
      <ul :id="ids.listbox" ref="list" class="wk-select__list" role="listbox" :aria-label="label" :aria-multiselectable="multiple ? 'true' : undefined">
        <li v-if="virt.range.value.before" class="wk-select__spacer" role="presentation" :style="{ blockSize: `${virt.range.value.before}px` }" />
        <li
          v-for="r in visible"
          :id="optionId(r.i)"
          :key="r.item.value"
          role="option"
          :aria-setsize="isVirtual ? results.length : undefined"
          :aria-posinset="isVirtual ? r.i + 1 : undefined"
          :class="['wk-select__option', { 'wk-select__option--active': r.i === active }]"
          :aria-selected="isSelected(r.item.value) ? 'true' : 'false'"
          :aria-disabled="r.item.disabled ? 'true' : undefined"
          @pointerdown.prevent
          @click="choose(r.i)"
          @pointermove="!r.item.disabled && (active = r.i)"
        >
          <slot name="option" :option="r.item" :match="r.match">
            <span class="wk-select__check" aria-hidden="true">
              <svg v-if="isSelected(r.item.value)" viewBox="0 0 24 24"><path d="M9.55 18 3.85 12.3l1.43-1.43 4.27 4.28 9.17-9.18 1.43 1.43Z" fill="currentColor" /></svg>
            </span>
            <span class="wk-select__text">
              <span class="wk-select__option-label">
                <template v-for="(seg, k) in highlightSegments(r.item.label, r.match?.ranges ?? [])" :key="k">
                  <mark v-if="seg.match" class="wk-combobox__mark">{{ seg.text }}</mark>
                  <template v-else>{{ seg.text }}</template>
                </template>
              </span>
              <span v-if="r.item.description" class="wk-select__option-desc">{{ r.item.description }}</span>
            </span>
          </slot>
        </li>
        <li v-if="virt.range.value.after" class="wk-select__spacer" role="presentation" :style="{ blockSize: `${virt.range.value.after}px` }" />
        <li v-if="loading && !results.length" class="wk-combobox__status" role="presentation">{{ loadingText }}</li>
        <li v-else-if="showEmpty" class="wk-combobox__status" role="presentation">{{ noResultsText }}</li>
      </ul>
    </WPopover>

    <!-- Always rendered so the live region exists before the first error (see WTextField). -->
    <div :id="ids.support" :class="['wk-field__support', { 'wk-field__support--empty': !supportText }]">
      <span class="wk-field__support-text" aria-live="polite">{{ supportText }}</span>
    </div>
    <span class="wk-visually-hidden" role="status" aria-live="polite" aria-atomic="true">{{ announcement }}</span>
    <span v-if="selectionDescription" :id="ids.selection" class="wk-visually-hidden">{{ selectionDescription }}</span>
    <template v-if="name">
      <template v-if="multiple">
        <input v-for="v in values" :key="v" type="hidden" :name="name" :value="v" />
      </template>
      <input v-else type="hidden" :name="name" :value="model ?? ''" />
    </template>
  </div>
</template>
