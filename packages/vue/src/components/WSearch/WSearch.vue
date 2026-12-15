<script setup lang="ts">
/**
 * WSearch — M3 search bar + search view.
 *
 *  - The bar is a `role="search"` landmark: a pill with a leading icon, the field and optional
 *    trailing actions (avatar, voice…).
 *  - **Docked view** (medium windows and up): the bar holds a real input with combobox semantics
 *    (APG "list autocomplete with manual selection"); suggestions drop down attached to the bar.
 *  - **Full-screen view** (compact windows): the bar is a button that opens a full-screen dialog
 *    whose header has a back button and the focused input — M3's mobile search. Focus is trapped,
 *    the page does not scroll, and closing returns focus to the bar.
 *  - ↓/↑ highlight suggestions (the input keeps focus, `aria-activedescendant`), Enter submits the
 *    text or picks the highlighted suggestion, Esc closes the suggestions, then clears the text.
 *  - Suggestions filter accent-/case-insensitively with the match in bold (`:filter="false"` for
 *    server results). The default slot adds anything below them: recent searches, results…
 *  - `search` fires debounced while typing (server suggestions); the count is announced politely.
 *  - `glass` (or the site-wide setting) puts the docked bar on Liquid Glass, the iOS 26 search
 *    capsule; the suggestions float under it on a frosted panel. The full-screen view stays opaque.
 */
import { filterByText, findEnabledIndex, type TextMatch } from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { provideGlassSurface, useGlass } from '../../composables/useGlass.ts'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'
import type { GlassPreference } from '../../context.ts'
import { useExposedFocus } from '../../utils/focus.ts'
import WDialog from '../WDialog/WDialog.vue'
import WGlass from '../WGlass/WGlass.vue'
import WPopover from '../WPopover/WPopover.vue'
import type { SelectOption, SelectValue } from '../WSelect/types.ts'
import WSpinner from '../WSpinner/WSpinner.vue'
import WSearchList from './WSearchList.vue'
import { densityAttrs, type Density } from '../../utils/density.ts'

// class/style go on the root; other attributes (data-*, autocapitalize, listeners) on the input.
defineOptions({ name: 'WSearch', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    placeholder?: string
    /** Accessible name of the field and the landmark (defaults to `placeholder`). */
    label?: string
    suggestions?: Array<SelectOption | string>
    /** Filter suggestions client-side (default). `false` = they are already filtered (server). */
    filter?: boolean
    loading?: boolean
    /** `auto` = full-screen on compact windows, docked otherwise. */
    view?: 'auto' | 'docked' | 'fullscreen'
    disabled?: boolean
    /** The bar's density (full-strength, like the field family's heights). Unset inherits the nearest `[data-density]`. */
    density?: Density
    /** Debounce for the `search` event (ms). */
    searchDebounce?: number
    noResultsText?: string
    loadingText?: string
    backLabel?: string
    clearLabel?: string
    /** Text announced when the suggestion count changes. */
    resultsText?: (count: number) => string
    /** Close the suggestions / the full-screen view on submit. `false` for views that show results inline. */
    closeOnSubmit?: boolean
    name?: string
    /** Liquid Glass bar (`true` adaptive, `'dark'`); `false` opts out of the site-wide setting. */
    glass?: GlassPreference
    /** Where the suggestions and the full-screen view are teleported (a selector), or `false` to render them in place. */
    teleport?: string | false
  }>(),
  {
    placeholder: 'Search',
    label: undefined,
    density: undefined,
    suggestions: () => [],
    filter: true,
    view: 'auto',
    searchDebounce: 200,
    noResultsText: undefined,
    loadingText: 'Loading…',
    backLabel: 'Back',
    clearLabel: 'Clear search',
    resultsText: (n: number) => (n === 1 ? '1 suggestion' : `${n} suggestions`),
    closeOnSubmit: true,
    name: undefined,
    glass: undefined,
    teleport: 'body',
  },
)
const query = defineModel<string>({ default: '' })
const glassTint = useGlass(() => props.glass)
provideGlassSurface(() => glassTint.value !== null)
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{
  search: [query: string]
  submit: [query: string]
  select: [value: SelectValue, option: SelectOption]
  /** The suggestions panel (docked) or the full-screen view has finished opening. */
  opened: []
  /** …and has finished closing. */
  closed: []
}>()
const slots = defineSlots<{
  leading?: () => unknown
  trailing?: () => unknown
  suggestion?: (p: { option: SelectOption; match: TextMatch | null }) => unknown
  default?: (p: { query: string; close: () => void }) => unknown
}>()

const uid = useId()
const ids = { input: `wk-search-input-${uid}`, listbox: `wk-search-list-${uid}` }
const optionId = (i: number) => `wk-search-opt-${uid}-${i}`
const a11yName = computed(() => props.label ?? props.placeholder)

const sizeClass = useWindowSizeClass()
// `auto` resolves after mount: the server can't know the window size, and rendering the docked bar
// first (which looks identical to the full-screen trigger) keeps SSR hydration exact.
const mounted = ref(false)
onMounted(() => (mounted.value = true))
const fullscreen = computed(() => props.view === 'fullscreen' || (props.view === 'auto' && mounted.value && sizeClass.value === 'compact'))
// Switching layouts while open (rotation, resize) would strand focus in a view that is gone.
watch(fullscreen, () => close())

const popover = ref<{ surface: HTMLElement | null } | null>(null)
const dockedInput = ref<HTMLInputElement | null>(null)
const viewInput = ref<HTMLInputElement | null>(null)
const input = () => (fullscreen.value ? viewInput.value : dockedInput.value)
const active = ref(-1)
const focused = ref(false)

const opts = computed<SelectOption[]>(() => props.suggestions.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)))
const results = computed(() => {
  if (!props.filter || query.value.trim() === '') return opts.value.map((item, index) => ({ item, index, match: null as TextMatch | null }))
  return filterByText(opts.value, query.value, (o) => o.label)
})
const disabledAt = (i: number) => Boolean(results.value[i]?.item.disabled)
const status = computed(() => {
  if (props.loading && !results.value.length) return props.loadingText
  if (props.noResultsText && !props.loading && !results.value.length && query.value.trim() !== '') return props.noResultsText
  return ''
})
const hasContent = computed(() => results.value.length > 0 || Boolean(status.value) || Boolean(slots.default))
/** The docked suggestion surface is showing (the full-screen view always shows its content). */
const popupOpen = computed(() => open.value && !fullscreen.value && hasContent.value)
const listShown = computed(() => (fullscreen.value ? open.value : popupOpen.value) && (results.value.length > 0 || Boolean(status.value)))

/* live region: result counts, debounced so typing doesn't spam */
const announcement = ref('')
let announceTimer: ReturnType<typeof setTimeout> | undefined
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch([() => results.value.length, listShown], ([n, shown]) => {
  clearTimeout(announceTimer)
  if (!shown || query.value.trim() === '') return
  announceTimer = setTimeout(() => (announcement.value = props.loading ? props.loadingText : props.resultsText(n)), 400)
})
onBeforeUnmount(() => {
  clearTimeout(searchTimer)
  clearTimeout(announceTimer)
})
// New results invalidate the highlight; so does closing (the dialog closes itself via v-model on Esc).
watch(results, () => (active.value = -1))
watch(open, (v) => {
  if (!v) active.value = -1
})

function show() {
  if (props.disabled || open.value) return
  open.value = true
}
function close() {
  if (!open.value) return
  open.value = false
  active.value = -1
}
function onInput(e: Event) {
  // The model ref is stale right after the write (the parent hasn't re-rendered): use the local value.
  const q = (e.target as HTMLInputElement).value
  query.value = q
  active.value = -1
  show()
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => emit('search', q), props.searchDebounce)
}
function choose(i: number) {
  const r = results.value[i]
  if (!r || r.item.disabled) return
  query.value = r.item.label
  emit('select', r.item.value, r.item)
  close()
}
function submit() {
  clearTimeout(searchTimer)
  emit('submit', query.value.trim())
  if (props.closeOnSubmit) close()
  else active.value = -1
}
function clear() {
  query.value = ''
  active.value = -1
  clearTimeout(searchTimer)
  emit('search', '')
  input()?.focus()
}
function move(step: 1 | -1) {
  const n = results.value.length
  if (!n) return
  active.value = findEnabledIndex(disabledAt, n, active.value < 0 && step === -1 ? n : active.value, step)
  void nextTick(() => document.getElementById(optionId(active.value))?.scrollIntoView?.({ block: 'nearest' }))
}

function onKeydown(e: KeyboardEvent) {
  // While an input method composes, Enter confirms the text — it must not submit half a query.
  if (props.disabled || e.isComposing) return
  switch (e.key) {
    case 'ArrowDown':
    case 'ArrowUp':
      e.preventDefault()
      if (!open.value) show()
      move(e.key === 'ArrowDown' ? 1 : -1)
      break
    case 'Enter':
      e.preventDefault() // the form's submit is ours; never a page navigation
      if (listShown.value && active.value >= 0) choose(active.value)
      else submit()
      break
    case 'Escape':
      // Full screen: the dialog closes the view (one Esc = back, like the back button).
      if (fullscreen.value) return
      if (popupOpen.value) {
        e.preventDefault()
        e.stopPropagation()
        close()
      } else if (query.value) {
        e.preventDefault()
        clear()
      }
      break
  }
}

function onFocusOut(e: FocusEvent) {
  const to = e.relatedTarget as Node | null
  const root = e.currentTarget as HTMLElement
  if (to && (root.contains(to) || popover.value?.surface?.contains(to))) return
  focused.value = false
  if (!fullscreen.value) close()
}

const comboAttrs = computed(() => ({
  role: 'combobox',
  'aria-autocomplete': (props.filter ? 'list' : 'none') as 'list' | 'none',
  'aria-expanded': listShown.value ? ('true' as const) : ('false' as const),
  // Only while the list is rendered: a reference to a missing element is an ARIA error.
  'aria-controls': listShown.value ? ids.listbox : undefined,
  'aria-activedescendant': listShown.value && active.value >= 0 ? optionId(active.value) : undefined,
}))

// Full screen and closed, the input does not exist yet: focus the bar's button instead.
const focusRoot = useExposedFocus()
defineExpose({ focus: () => (input()?.isConnected ? input()!.focus() : focusRoot()), open: show, close, submit, clear })
</script>

<template>
  <div
    v-bind="densityAttrs(density)"
    :class="[
      'wk-search',
      { 'wk-search--open': popupOpen, 'wk-search--focused': focused, 'wk-search--disabled': disabled, 'wk-search--fullscreen': fullscreen },
      { 'wk-search--glass': glassTint, 'wk-search--glass-dark': glassTint === 'dark' },
      $attrs.class,
    ]"
    :style="($attrs.style as any)"
    @focusout="onFocusOut"
  >
    <WPopover
      ref="popover"
      :open="popupOpen"
      role="presentation"
      placement="bottom-start"
      :offset="glassTint ? 8 : 0"
      match-width
      :auto-focus="false"
      :surface-class="['wk-search__popover', { 'wk-search__popover--glass': glassTint, 'wk-search__popover--glass-dark': glassTint === 'dark' }]"
      :glass="false"
      :teleport="teleport"
      @close="close"
      @opened="emit('opened')"
      @closed="emit('closed')"
    >
      <template #activator>
        <!-- A div, not a <form>: WSearch may sit inside the app's own form (nested forms are invalid
             and dropped by the HTML parser, which would break hydration). Enter is handled in onKeydown. -->
        <div role="search" class="wk-search__bar" :aria-label="a11yName">
          <WGlass
            v-if="glassTint"
            as="span"
            class="wk-glass-layer wk-glass-layer--regular"
            radius="auto"
            :bezel="16"
            :thickness="24"
            :blur="3"
            :specular="0.55"
            :tint="glassTint"
          />
          <span class="wk-search__leading" aria-hidden="true">
            <slot name="leading">
              <svg viewBox="0 0 24 24" focusable="false"><path d="m19.6 21-6.3-6.3q-.75.6-1.73.95T9.5 16q-2.73 0-4.61-1.89T3 9.5q0-2.73 1.89-4.61T9.5 3q2.73 0 4.61 1.89T16 9.5q0 1.1-.35 2.08t-.95 1.72l6.3 6.3ZM9.5 14q1.88 0 3.19-1.31T14 9.5q0-1.88-1.31-3.19T9.5 5Q7.63 5 6.31 6.31T5 9.5q0 1.88 1.31 3.19T9.5 14Z" fill="currentColor" /></svg>
            </slot>
          </span>
          <button
            v-if="fullscreen"
            type="button"
            class="wk-search__trigger"
            aria-haspopup="dialog"
            :aria-expanded="open ? 'true' : 'false'"
            :disabled="disabled"
            @click="show"
          >
            <span :class="query ? 'wk-search__trigger-text' : 'wk-search__placeholder'">{{ query || placeholder }}</span>
            <span v-if="query" class="wk-visually-hidden">, {{ a11yName }}</span>
          </button>
          <input
            v-else
            :id="ids.input"
            ref="dockedInput"
            v-bind="{ ...$attrs, class: undefined, style: undefined, ...comboAttrs }"
            class="wk-search__input"
            type="search"
            enterkeyhint="search"
            autocomplete="off"
            spellcheck="false"
            :name="name"
            :aria-label="a11yName"
            :value="query"
            :placeholder="placeholder"
            :disabled="disabled"
            @input="onInput"
            @keydown="onKeydown"
            @focus="focused = true"
            @click="show"
          />
          <WSpinner v-if="loading && !fullscreen" class="wk-search__spinner" :size="20" />
          <button
            v-if="query && !fullscreen && !disabled"
            type="button"
            class="wk-search__action"
            :aria-label="clearLabel"
            @pointerdown.prevent
            @click="clear"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" fill="currentColor" /></svg>
          </button>
          <span v-if="$slots.trailing" class="wk-search__trailing"><slot name="trailing" /></span>
        </div>
      </template>
      <WSearchList
        v-if="listShown"
        :id="ids.listbox"
        :label="a11yName"
        :results="results"
        :active="active"
        :option-id="optionId"
        :status="status"
        @choose="choose"
        @hover="active = $event"
      >
        <template v-if="$slots.suggestion" #suggestion="p"><slot name="suggestion" v-bind="p" /></template>
      </WSearchList>
      <div v-if="$slots.default" class="wk-search__content"><slot :query="query" :close="close" /></div>
    </WPopover>

    <WDialog
      v-if="fullscreen"
      v-model:open="open"
      size="full"
      sheet="never"
      :glass="false"
      hide-close
      class="wk-search__view"
      :aria-label="a11yName"
      :teleport="teleport"
      @opened="emit('opened')"
      @closed="emit('closed')"
    >
      <!-- Not a second search landmark: the modal dialog is already named, and the bar is one. -->
      <div class="wk-search__header">
        <button type="button" class="wk-search__action" :aria-label="backLabel" @click="close">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m7.83 13 5.6 5.6L12 20l-8-8 8-8 1.43 1.4-5.6 5.6H20v2Z" fill="currentColor" /></svg>
        </button>
        <input
          :id="ids.input"
          ref="viewInput"
          v-bind="{ ...$attrs, class: undefined, style: undefined, ...comboAttrs }"
          class="wk-search__input"
          type="search"
          enterkeyhint="search"
          autocomplete="off"
          spellcheck="false"
          autofocus
          :aria-label="a11yName"
          :value="query"
          :placeholder="placeholder"
          @input="onInput"
          @keydown="onKeydown"
        />
        <WSpinner v-if="loading" class="wk-search__spinner" :size="20" />
        <button v-if="query" type="button" class="wk-search__action" :aria-label="clearLabel" @pointerdown.prevent @click="clear">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" fill="currentColor" /></svg>
        </button>
      </div>
      <WSearchList
        v-if="listShown"
        :id="ids.listbox"
        :label="a11yName"
        :results="results"
        :active="active"
        :option-id="optionId"
        :status="status"
        @choose="choose"
        @hover="active = $event"
      >
        <template v-if="$slots.suggestion" #suggestion="p"><slot name="suggestion" v-bind="p" /></template>
      </WSearchList>
      <div v-if="$slots.default" class="wk-search__content"><slot :query="query" :close="close" /></div>
    </WDialog>
    <span class="wk-visually-hidden" role="status" aria-live="polite" aria-atomic="true">{{ announcement }}</span>
    <!-- Full screen: the input lives in a teleported dialog, outside the app's form. -->
    <input v-if="name && fullscreen" type="hidden" :name="name" :value="query" />
  </div>
</template>
