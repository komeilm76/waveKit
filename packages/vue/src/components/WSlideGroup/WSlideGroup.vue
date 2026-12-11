<script setup lang="ts">
/**
 * WSlideGroup — a row (or column) of items that scrolls when it does not fit: chips, cards,
 * thumbnails, filter buttons. Optional selection through WSlideGroupItem.
 *
 *  - **Scrolling stays native** (touch, trackpad, Shift+wheel, keyboard focus), with a fade only on
 *    the edge that has more content.
 *  - **Arrows** page by whole items: forward, the first item cut off at the end becomes the first
 *    fully in view; back mirrors that. `showArrows="auto"` shows them when the content overflows on
 *    devices with a fine pointer (touch users swipe); `always`, or `never`. They are pointer
 *    conveniences, kept out of the Tab order and the accessibility tree, because keyboard and
 *    screen-reader users reach every item directly and scrolling follows the focus.
 *  - **Focus** landing on an item that is cut off, or under a fade, brings it fully into view.
 *  - **Selection** (Vuetify's `v-slide-group`): `v-model` with WSlideGroupItem `value`s; `multiple`
 *    (an array in document order), `mandatory` (`'force'` also selects the first enabled item while
 *    nothing is), `max`. The selected item is brought into view on mount and when one is added to
 *    the selection (`centerActive` centres it instead); deselecting never moves the row.
 *  - RTL: the start is on the right, and the arrows and paging mirror. `direction="vertical"` for a
 *    column (give the group a height).
 *  - Reduced motion: paging jumps instead of gliding.
 */
import { logicalScroll, slideCenterTarget, slidePageTarget, slideRevealTarget, type SlideSpan } from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, shallowReactive, watch } from 'vue'
import { useMediaQuery } from '../../composables/useMediaQuery.ts'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'
import { SLIDE_GROUP_KEY, type SlideGroupContext, type SlideGroupMember, type SlideValue } from './context.ts'

defineOptions({ name: 'WSlideGroup' })

const props = withDefaults(
  defineProps<{
    multiple?: boolean
    /** Never let the last selection go; `'force'` also selects the first enabled item while nothing is. */
    mandatory?: boolean | 'force'
    /** Most items a multiple selection may hold. */
    max?: number
    disabled?: boolean
    direction?: 'horizontal' | 'vertical'
    showArrows?: 'auto' | 'always' | 'never'
    /** Centre the selected item instead of only bringing it into view. */
    centerActive?: boolean
    /** Space between items (px). */
    gap?: number
    /** Accessible name of the group. */
    label?: string
    prevLabel?: string
    nextLabel?: string
  }>(),
  { mandatory: false, max: undefined, direction: 'horizontal', showArrows: 'auto', gap: 8, label: undefined, prevLabel: 'Scroll back', nextLabel: 'Scroll forward' },
)
const model = defineModel<SlideValue | SlideValue[] | null>({ default: null })
const emit = defineEmits<{ change: [value: SlideValue | SlideValue[] | null] }>()
defineSlots<{ default?: () => unknown; prev?: (props: { disabled: boolean }) => unknown; next?: (props: { disabled: boolean }) => unknown }>()

/** Width of the edge fade; paging and revealing keep items clear of it. */
const FADE = 16
const vertical = computed(() => props.direction === 'vertical')
const viewport = ref<HTMLElement | null>(null)
const content = ref<HTMLElement | null>(null)
const overflow = ref(false)
const atStart = ref(true)
const atEnd = ref(true)
let rtl = false

const finePointer = useMediaQuery('(hover: hover) and (pointer: fine)')
const arrows = computed(() => props.showArrows === 'always' || (props.showArrows === 'auto' && finePointer.value && overflow.value))
const reduced = useReducedMotion()

/* ---------------------------------------------------------------- geometry */
/** The writing direction, read at each user action (it can change at run time). */
function readDirection() {
  rtl = !vertical.value && !!viewport.value && getComputedStyle(viewport.value).direction === 'rtl'
}
function metrics() {
  const v = viewport.value!
  const size = vertical.value ? v.clientHeight : v.clientWidth
  const full = vertical.value ? v.scrollHeight : v.scrollWidth
  // |scrollLeft| is the logical offset in both directions (RTL runs 0 → negative), so a scroll
  // event is measured right even before the direction is re-read after a run-time switch.
  const pos = vertical.value ? v.scrollTop : Math.abs(v.scrollLeft)
  return { size, max: Math.max(0, full - size), pos }
}
function measure() {
  if (!viewport.value) return
  const { max, pos } = metrics()
  overflow.value = max > 1
  atStart.value = pos <= 1
  atEnd.value = pos >= max - 1
}
/** Each item's extent from the content start (independent of the scroll position). */
function spanOf(el: Element): SlideSpan {
  const c = content.value!.getBoundingClientRect()
  const r = el.getBoundingClientRect()
  if (vertical.value) return { start: r.top - c.top, end: r.bottom - c.top }
  return rtl ? { start: c.right - r.right, end: c.right - r.left } : { start: r.left - c.left, end: r.right - c.left }
}
function scrollToOffset(offset: number) {
  const v = viewport.value
  if (!v) return
  const behavior: ScrollBehavior = reduced.value ? 'auto' : 'smooth'
  if (vertical.value) v.scrollTo({ top: offset, behavior })
  else v.scrollTo({ left: logicalScroll(offset, rtl), behavior })
}
function page(direction: 1 | -1) {
  if (!viewport.value || !content.value) return
  readDirection()
  const { size, max, pos } = metrics()
  const spans = [...content.value.children].map(spanOf)
  scrollToOffset(slidePageTarget(spans, pos, size, max, direction, FADE))
}
function reveal(el: Element, center = false) {
  if (!viewport.value || !content.value) return
  readDirection()
  const { size, max, pos } = metrics()
  const span = spanOf(el)
  const target = center ? slideCenterTarget(span, size, max) : slideRevealTarget(span, pos, size, max, FADE)
  if (Math.abs(target - pos) > 0.5) scrollToOffset(target)
}
/** The focused item is brought fully into view (the browser alone may leave it under a fade). */
function onFocusIn(e: FocusEvent) {
  const item = [...(content.value?.children ?? [])].find((c) => c.contains(e.target as Node))
  if (item) reveal(item)
}

let ro: ResizeObserver | null = null
onMounted(() => {
  readDirection()
  measure()
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => {
      readDirection()
      measure()
    })
    ro.observe(viewport.value!)
    ro.observe(content.value!)
  }
  force()
  revealSelected(selected.value, true)
})
onBeforeUnmount(() => ro?.disconnect())

/* --------------------------------------------------------------- selection */
const members = shallowReactive(new Set<SlideGroupMember>())
const selected = computed(() => new Set(model.value == null ? [] : Array.isArray(model.value) ? model.value : [model.value]))
/** Members in document order. */
function ordered(): SlideGroupMember[] {
  return [...members].sort((a, b) => {
    const x = a.el()
    const y = b.el()
    if (!x || !y) return 0
    return x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
  })
}
function commit(next: SlideValue | SlideValue[] | null) {
  model.value = next
  emit('change', next)
}
function select(value: SlideValue, on: boolean) {
  if (props.disabled || selected.value.has(value) === on) return
  if (!props.multiple) {
    if (!on && props.mandatory) return
    commit(on ? value : null)
    return
  }
  const set = new Set(selected.value)
  if (on) {
    if (props.max !== undefined && set.size >= props.max) return
    set.add(value)
  } else {
    if (props.mandatory && set.size <= 1) return
    set.delete(value)
  }
  // document order; values no item renders (yet) are kept, after them
  const order = ordered().map((m) => m.value())
  commit([...order.filter((v): v is SlideValue => v !== undefined && set.has(v)), ...[...set].filter((v) => !order.includes(v))])
}
function force() {
  if (props.mandatory !== 'force' || selected.value.size) return
  const first = ordered().find((m) => !m.disabled() && m.value() !== undefined)
  if (first) commit(props.multiple ? [first.value()!] : first.value()!)
}
/** Brings the first item (in document order) whose value is in `values` into view. */
function revealSelected(values: ReadonlySet<SlideValue>, initial = false) {
  const el = ordered().find((m) => values.has(m.value()!))?.el()
  if (!el) return
  if (initial && !props.centerActive) {
    // On mount: jump (no animation) so the page doesn't open with a glide.
    const v = viewport.value
    if (!v || !content.value) return
    readDirection()
    const { size, max, pos } = metrics()
    const target = slideRevealTarget(spanOf(el), pos, size, max, FADE)
    if (vertical.value) v.scrollTop = target
    else v.scrollLeft = logicalScroll(target, rtl)
    measure()
    return
  }
  reveal(el, props.centerActive)
}
// Only what was added is revealed: deselecting (in a multiple group, while the user is browsing
// elsewhere in the row) must not scroll back to some other selected item.
watch(
  selected,
  (now, before) => {
    const added = new Set([...now].filter((v) => !before?.has(v)))
    if (added.size) nextTick(() => revealSelected(added))
  },
  { flush: 'post' },
)
watch(() => [members.size, props.mandatory, props.multiple], () => nextTick(force))

const context: SlideGroupContext = {
  isSelected: (v) => selected.value.has(v),
  toggle: (v) => select(v, !selected.value.has(v)),
  select,
  get disabled() {
    return props.disabled
  },
  register(member) {
    members.add(member)
    return () => members.delete(member)
  },
}
provide(SLIDE_GROUP_KEY, context)
defineExpose({ page, measure })
</script>

<template>
  <div
    :class="['wk-slide-group', `wk-slide-group--${direction}`, { 'wk-slide-group--arrows': arrows, 'wk-slide-group--disabled': disabled }]"
    :role="label ? 'group' : undefined"
    :aria-label="label"
    :style="{ '--_gap': `${gap}px` }"
  >
    <button v-if="arrows" type="button" class="wk-slide-group__arrow wk-slide-group__arrow--prev" tabindex="-1" aria-hidden="true" :title="prevLabel" :disabled="atStart" @mousedown.prevent @click="page(-1)">
      <slot name="prev" :disabled="atStart"><svg viewBox="0 0 24 24" focusable="false"><path d="m14 18-6-6 6-6 1.4 1.4-4.6 4.6 4.6 4.6Z" /></svg></slot>
    </button>
    <div
      ref="viewport"
      :class="['wk-slide-group__viewport', { 'wk-slide-group__viewport--fade-start': !atStart, 'wk-slide-group__viewport--fade-end': !atEnd }]"
      @scroll.passive="measure"
      @focusin="onFocusIn"
    >
      <div ref="content" class="wk-slide-group__content"><slot /></div>
    </div>
    <button v-if="arrows" type="button" class="wk-slide-group__arrow wk-slide-group__arrow--next" tabindex="-1" aria-hidden="true" :title="nextLabel" :disabled="atEnd" @mousedown.prevent @click="page(1)">
      <slot name="next" :disabled="atEnd"><svg viewBox="0 0 24 24" focusable="false"><path d="m9.4 18-1.4-1.4 4.6-4.6L8 7.4 9.4 6l6 6Z" /></svg></slot>
    </button>
  </div>
</template>
