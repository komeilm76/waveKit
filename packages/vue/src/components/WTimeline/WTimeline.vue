<script setup lang="ts" generic="T extends TimelineItem">
/**
 * WTimeline — events in order (order tracking, activity feeds, histories).
 *
 *  - An ordered list (`<ol>`). Each item has a dot, a connector to the next item, a `title`,
 *    optional `time` and `text`, and an `opposite` column (`align="alternate"` or the slot).
 *  - Item `state`: `done` (filled dot), `active` (ringed dot; the item gets `aria-current="step"`),
 *    `pending` (hollow dot and a dashed connector), or none. `color` tints the dot.
 *  - `align`: `start` (content after the line, default) or `alternate` (zig-zag). Vertical alternate
 *    drops to `start` in containers narrower than 560 px (container query on the list), so it is
 *    never cramped on phones; the time then moves back into the content instead of disappearing.
 *  - `horizontal` lays the events out in a row (a grid with subgrid rows, so every dot sits on one
 *    line whatever the text length). Columns share the width and the row scrolls sideways when
 *    there is not enough of it; the active step is scrolled into view. With `alternate` the content
 *    zig-zags above and below the line; an `opposite` slot sits above the line.
 *    While the row overflows it is a tab stop (WCAG 2.1.1): keyboard users scroll it with the arrow
 *    keys, as nothing inside it is focusable.
 *  - Works in shrink-to-fit parents (flex items, inline blocks, popovers): the host never collapses.
 *  - Slots: `item` (content), `dot`, `opposite`. All receive `{ item, index }`.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

export interface TimelineItem {
  title?: string
  time?: string
  text?: string
  state?: 'done' | 'active' | 'pending'
  color?: 'primary' | 'secondary' | 'tertiary' | 'error' | 'success' | 'warning'
}

defineOptions({ name: 'WTimeline' })

const props = withDefaults(
  defineProps<{
    items: T[]
    align?: 'start' | 'alternate'
    horizontal?: boolean
    /** Smaller dots and spacing. */
    dense?: boolean
  }>(),
  { align: 'start' },
)
defineSlots<{
  item?: (p: { item: T; index: number }) => unknown
  dot?: (p: { item: T; index: number }) => unknown
  opposite?: (p: { item: T; index: number }) => unknown
}>()

const host = ref<HTMLElement | null>(null)
const activeIndex = computed(() => props.items.findIndex((i) => i.state === 'active'))

/** Horizontal: bring the active step into the scrolled row (only the row scrolls, never the page). */
function revealActive(smooth: boolean) {
  const el = host.value
  if (!props.horizontal || !el || activeIndex.value < 0 || el.scrollWidth <= el.clientWidth) return
  const li = el.querySelectorAll<HTMLElement>('.wk-timeline__item')[activeIndex.value]
  if (!li) return
  const h = el.getBoundingClientRect()
  const r = li.getBoundingClientRect()
  // Keep it whole on screen, leaning toward the centre (scrollLeft grows rightward in LTR and RTL).
  const delta = r.left + r.width / 2 - (h.left + h.width / 2)
  if (typeof el.scrollBy === 'function') el.scrollBy({ left: delta, behavior: smooth ? 'smooth' : 'auto' })
  else el.scrollLeft += delta
}
/** Horizontal and wider than its host: the row scrolls, so it must be reachable from the keyboard. */
const scrollable = ref(false)
function measure() {
  const el = host.value
  scrollable.value = !!el && props.horizontal && el.scrollWidth > el.clientWidth + 1
}
let ro: ResizeObserver | undefined
onMounted(() => {
  revealActive(false)
  measure()
  if (typeof ResizeObserver === 'undefined' || !host.value) return
  ro = new ResizeObserver(measure)
  ro.observe(host.value)
  const list = host.value.firstElementChild
  if (list) ro.observe(list)
})
onBeforeUnmount(() => ro?.disconnect())
watch([activeIndex, () => props.horizontal], () => nextTick(() => revealActive(true)))
watch([() => props.items.length, () => props.horizontal], () => nextTick(measure))
</script>

<template>
  <div
    ref="host"
    :tabindex="scrollable ? 0 : undefined"
    :class="['wk-timeline-host', { 'wk-timeline-host--horizontal': horizontal, 'wk-timeline-host--alternate': align === 'alternate' && !horizontal }]"
  >
    <ol :class="['wk-timeline', `wk-timeline--${align}`, { 'wk-timeline--horizontal': horizontal, 'wk-timeline--dense': dense }]">
      <li
        v-for="(item, index) in items"
        :key="index"
        :class="['wk-timeline__item', item.state && `wk-timeline__item--${item.state}`, item.color && `wk-timeline__item--${item.color}`]"
        :aria-current="item.state === 'active' ? 'step' : undefined"
      >
        <div v-if="align === 'alternate' || $slots.opposite" class="wk-timeline__opposite">
          <slot name="opposite" :item="item" :index="index"><span v-if="align === 'alternate' && item.time" class="wk-timeline__time">{{ item.time }}</span></slot>
        </div>
        <div class="wk-timeline__axis" aria-hidden="true">
          <span class="wk-timeline__dot"><slot name="dot" :item="item" :index="index" /></span>
          <span v-if="index < items.length - 1" :class="['wk-timeline__connector', { 'wk-timeline__connector--pending': items[index + 1]?.state === 'pending' }]" />
        </div>
        <div class="wk-timeline__content">
          <slot name="item" :item="item" :index="index">
            <!-- Alternate: the time lives in the opposite column; this copy shows only while that column is hidden. -->
            <span v-if="item.time" :class="['wk-timeline__time', { 'wk-timeline__time--inline': align === 'alternate' }]">{{ item.time }}</span>
            <div v-if="item.title" class="wk-timeline__title">{{ item.title }}</div>
            <div v-if="item.text" class="wk-timeline__text">{{ item.text }}</div>
          </slot>
        </div>
      </li>
    </ol>
  </div>
</template>
