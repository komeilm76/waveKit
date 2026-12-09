<script setup lang="ts" generic="T extends TimelineItem">
/**
 * WTimeline — events in order (order tracking, activity feeds, histories).
 *
 *  - An ordered list (`<ol>`). Each item has a dot, a connector to the next item, a `title`,
 *    optional `time` and `text`, and an `opposite` column (`align="alternate"` or the slot).
 *  - Item `state`: `done` (filled dot), `active` (ringed dot; the item gets `aria-current="step"`),
 *    `pending` (hollow dot and a dashed connector), or none. `color` tints the dot.
 *  - `align`: `start` (content after the line, default) or `alternate` (zig-zag). Alternate drops to
 *    `start` in narrow containers through a container query, so it is never cramped on phones.
 *  - `horizontal` lays the events out in a row that scrolls sideways.
 *  - Slots: `item` (content), `dot`, `opposite`. All receive `{ item, index }`.
 */
export interface TimelineItem {
  title?: string
  time?: string
  text?: string
  state?: 'done' | 'active' | 'pending'
  color?: 'primary' | 'secondary' | 'tertiary' | 'error' | 'success' | 'warning'
}

defineOptions({ name: 'WTimeline' })

withDefaults(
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
</script>

<template>
  <div :class="['wk-timeline-host', { 'wk-timeline-host--horizontal': horizontal }]">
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
            <span v-if="item.time && align !== 'alternate'" class="wk-timeline__time">{{ item.time }}</span>
            <div v-if="item.title" class="wk-timeline__title">{{ item.title }}</div>
            <div v-if="item.text" class="wk-timeline__text">{{ item.text }}</div>
          </slot>
        </div>
      </li>
    </ol>
  </div>
</template>
