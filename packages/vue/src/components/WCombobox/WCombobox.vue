<script setup lang="ts">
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
 */
import '../../styles/field.css'
import '../../styles/listbox.css'
import { filterByText, findEnabledIndex, highlightSegments, type TextMatch } from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useVirtualList } from '../../composables/useVirtualList.ts'
import WPopover from '../WPopover/WPopover.vue'
import WSpinner from '../WSpinner/WSpinner.vue'
import type { SelectOption, SelectValue } from '../WSelect/types.ts'

defineOptions({ name: 'WCombobox', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    options: Array<SelectOption | string>
    label?: string
    placeholder?: string
    variant?: 'filled' | 'outlined'
    helper?: string
    error?: string | boolean
    disabled?: boolean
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
  }>(),
  {
    variant: 'filled',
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
  },
)
const model = defineModel<SelectValue | null>({ default: null })
const query = defineModel<string>('query', { default: '' })
const emit = defineEmits<{ change: [value: SelectValue | null]; search: [query: string] }>()
defineSlots<{ option?: (p: { option: SelectOption; match: TextMatch | null }) => unknown; leading?: () => unknown }>()

const uid = useId()
const ids = { input: `wk-cb-input-${uid}`, listbox: `wk-cb-listbox-${uid}`, support: `wk-cb-support-${uid}` }
const optionId = (i: number) => `wk-cb-opt-${uid}-${i}`

const input = ref<HTMLInputElement | null>(null)
const list = ref<HTMLElement | null>(null)
const open = ref(false)
const focused = ref(false)
const active = ref(-1)
/** True once the user has typed since the last selection — controls filtering. */
const dirty = ref(false)

const opts = computed<SelectOption[]>(() => props.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)))
const selected = computed(() => opts.value.find((o) => o.value === model.value) ?? null)
const results = computed(() => {
  if (!props.filter || !dirty.value) return opts.value.map((o, index) => ({ item: o, index, match: null as TextMatch | null }))
  return filterByText(opts.value, query.value, (o) => o.label)
})
const disabledAt = (i: number) => Boolean(results.value[i]?.item.disabled)

// Keep the text in sync with an externally changed value.
watch(
  () => model.value,
  () => {
    if (!dirty.value) query.value = selected.value?.label ?? (props.allowCustom && model.value != null ? String(model.value) : '')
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
const floated = computed(() => focused.value || query.value !== '' || Boolean(props.placeholder))
const hasError = computed(() => Boolean(props.error))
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
  if (props.disabled) return
  open.value = true
  const n = results.value.length
  if (at === 'none') return setActive(-1)
  if (at === 'last') return setActive(findEnabledIndex(disabledAt, n, n, -1))
  const sel = results.value.findIndex((r) => r.item.value === model.value)
  setActive(at === 'selected' && sel >= 0 ? sel : first())
}
function closeList() {
  open.value = false
  active.value = -1
}

function choose(i: number) {
  const r = results.value[i]
  if (!r || r.item.disabled) return
  model.value = r.item.value
  query.value = r.item.label
  dirty.value = false
  emit('change', r.item.value)
  closeList()
}
function commitText() {
  if (!dirty.value) return
  const text = query.value.trim()
  const exact = opts.value.find((o) => o.label.toLocaleLowerCase() === text.toLocaleLowerCase() && !o.disabled)
  if (exact) {
    model.value = exact.value
    query.value = exact.label
    emit('change', exact.value)
  } else if (props.allowCustom) {
    const v = text === '' ? null : text
    model.value = v
    emit('change', v)
  } else if (text === '') {
    model.value = null
    emit('change', null)
  } else {
    query.value = selected.value?.label ?? '' // revert: free text not allowed
  }
  dirty.value = false
}
function clear() {
  model.value = null
  query.value = ''
  dirty.value = false
  emit('change', null)
  input.value?.focus()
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
  if (props.disabled) return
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
      if (popupOpen.value && dirty.value && active.value >= 0 && !props.allowCustom) choose(active.value)
      closeList()
      break
  }
}

function onFocusOut(e: FocusEvent) {
  const to = e.relatedTarget as Node | null
  const root = e.currentTarget as HTMLElement
  if (to && (root.contains(to) || list.value?.contains(to))) return
  focused.value = false
  commitText()
  closeList()
}

function onPopoverClose() {
  closeList()
}

const inputAttrs = computed(() => ({
  role: 'combobox',
  'aria-autocomplete': 'list' as const,
  'aria-expanded': popupOpen.value ? ('true' as const) : ('false' as const),
  'aria-controls': ids.listbox,
  'aria-activedescendant': popupOpen.value && active.value >= 0 ? optionId(active.value) : undefined,
  'aria-describedby': supportText.value ? ids.support : undefined,
  'aria-invalid': hasError.value ? ('true' as const) : undefined,
}))

defineExpose({ focus: () => input.value?.focus(), open: () => openList(), close: closeList })
</script>

<template>
  <div
    :class="[
      'wk-field',
      'wk-combobox',
      `wk-field--${variant}`,
      {
        'wk-field--focused': focused,
        'wk-field--floated': floated,
        'wk-field--error': hasError,
        'wk-field--disabled': disabled,
        'wk-field--has-label': !!label,
        'wk-combobox--open': popupOpen,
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
      surface-class="wk-select__popover"
      @close="onPopoverClose"
    >
      <template #activator>
        <div class="wk-field__container" @click="input?.focus()">
          <span v-if="$slots.leading" class="wk-field__icon wk-field__icon--leading"><slot name="leading" /></span>
          <div class="wk-field__body">
            <label v-if="label" class="wk-field__label" :for="ids.input">
              {{ label }}<span v-if="required" class="wk-field__required" aria-hidden="true">*</span>
            </label>
            <div class="wk-field__row">
              <input
                :id="ids.input"
                ref="input"
                v-bind="{ ...$attrs, class: undefined, style: undefined, ...inputAttrs }"
                class="wk-field__input"
                type="text"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                :value="query"
                :placeholder="placeholder"
                :disabled="disabled"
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
            v-if="clearable && query && !disabled"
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
          <fieldset v-if="variant === 'outlined'" class="wk-field__outline" aria-hidden="true">
            <legend class="wk-field__notch"><span v-if="label">{{ label }}{{ required ? ' *' : '' }}</span></legend>
          </fieldset>
        </div>
      </template>
      <ul :id="ids.listbox" ref="list" class="wk-select__list" role="listbox" :aria-label="label">
        <li v-if="virt.range.value.before" class="wk-select__spacer" role="presentation" :style="{ blockSize: `${virt.range.value.before}px` }" />
        <li
          v-for="r in visible"
          :id="optionId(r.i)"
          :key="r.item.value"
          role="option"
          :aria-setsize="isVirtual ? results.length : undefined"
          :aria-posinset="isVirtual ? r.i + 1 : undefined"
          :class="['wk-select__option', { 'wk-select__option--active': r.i === active }]"
          :aria-selected="r.item.value === model ? 'true' : 'false'"
          :aria-disabled="r.item.disabled ? 'true' : undefined"
          @pointerdown.prevent
          @click="choose(r.i)"
          @pointermove="!r.item.disabled && (active = r.i)"
        >
          <slot name="option" :option="r.item" :match="r.match">
            <span class="wk-select__check" aria-hidden="true">
              <svg v-if="r.item.value === model" viewBox="0 0 24 24"><path d="M9.55 18 3.85 12.3l1.43-1.43 4.27 4.28 9.17-9.18 1.43 1.43Z" fill="currentColor" /></svg>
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

    <div v-if="supportText" :id="ids.support" class="wk-field__support">
      <span class="wk-field__support-text" aria-live="polite">{{ supportText }}</span>
    </div>
    <span class="wk-visually-hidden" role="status" aria-live="polite" aria-atomic="true">{{ announcement }}</span>
    <input v-if="name" type="hidden" :name="name" :value="model ?? ''" />
  </div>
</template>

<style>
@layer wavekit.components {
  .wk-combobox .wk-popover-anchor { display: flex; }
  .wk-combobox .wk-select__chevron { cursor: pointer; }
  .wk-combobox--open .wk-select__chevron svg { transform: rotate(180deg); }
  .wk-combobox__spinner { margin-inline-end: 4px; color: var(--wk-color-primary); }
  .wk-combobox__mark { background: none; color: inherit; font-weight: 700; }
  .wk-combobox__status { padding: 12px 16px; color: var(--wk-color-on-surface-variant); font-size: var(--wk-type-body-md-size); list-style: none; }
}
</style>
