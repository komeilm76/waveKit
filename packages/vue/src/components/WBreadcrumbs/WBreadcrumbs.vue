<script setup lang="ts" generic="T extends BreadcrumbItem">
/**
 * WBreadcrumbs — where the current page sits in the hierarchy.
 *
 *  - `<nav aria-label="Breadcrumb">` with an ordered list. The last item is the current page
 *    (`aria-current="page"`, not a link) unless it has `href` and `currentLink` is set.
 *  - Separators are drawn with CSS, so screen readers don't read "slash" between items. A custom
 *    separator goes in the `separator` prop (text) or slot. In RTL the default chevron mirrors.
 *  - `maxItems`: longer trails collapse their middle into a "…" button. Activating it expands the
 *    trail and moves focus to the first revealed item.
 *  - The `item` slot renders each crumb, e.g. as a `<RouterLink>`.
 *  - Long titles truncate with an ellipsis; the full text stays in the accessible name and tooltip.
 */
import { computed, nextTick, ref } from 'vue'

export interface BreadcrumbItem {
  title: string
  href?: string
  disabled?: boolean
}

defineOptions({ name: 'WBreadcrumbs' })

const props = withDefaults(
  defineProps<{
    items: T[]
    /** Text between items. Default: a chevron (mirrored in RTL). */
    separator?: string
    /** Collapse the middle of trails longer than this. */
    maxItems?: number
    /** Items kept at the start / end when collapsed. */
    itemsBeforeCollapse?: number
    itemsAfterCollapse?: number
    /** Accessible name of the navigation landmark. */
    label?: string
    /** Accessible name of the collapse button. */
    expandLabel?: string
    /** Render the last item as a link too (when it has `href`). */
    currentLink?: boolean
  }>(),
  { separator: undefined, maxItems: undefined, itemsBeforeCollapse: 1, itemsAfterCollapse: 1, label: 'Breadcrumb', expandLabel: 'Show path' },
)
defineSlots<{
  item?: (p: { item: T; index: number; current: boolean }) => unknown
  separator?: () => unknown
}>()

const expanded = ref(false)
const list = ref<HTMLOListElement | null>(null)
const collapsed = computed(() => {
  const n = props.items.length
  return !expanded.value && props.maxItems !== undefined && n > props.maxItems && props.itemsBeforeCollapse + props.itemsAfterCollapse < n
})
type Entry = { kind: 'item'; item: T; index: number } | { kind: 'ellipsis' }
const entries = computed<Entry[]>(() => {
  const all = props.items.map((item, index) => ({ kind: 'item' as const, item, index }))
  if (!collapsed.value) return all
  return [...all.slice(0, props.itemsBeforeCollapse), { kind: 'ellipsis' }, ...all.slice(all.length - props.itemsAfterCollapse)]
})
const isCurrent = (index: number) => index === props.items.length - 1
async function expand() {
  expanded.value = true
  await nextTick()
  const first = list.value?.querySelectorAll<HTMLElement>('.wk-breadcrumbs__link')[props.itemsBeforeCollapse]
  first?.focus()
}
</script>

<template>
  <nav class="wk-breadcrumbs" :aria-label="label" :data-separator="$slots.separator ? undefined : separator">
    <ol ref="list" class="wk-breadcrumbs__list" :style="separator && !$slots.separator ? { '--wk-breadcrumbs-separator': JSON.stringify(separator) } : undefined">
      <li
        v-for="(entry, i) in entries"
        :key="entry.kind === 'item' ? entry.index : 'ellipsis'"
        :class="['wk-breadcrumbs__item', { 'wk-breadcrumbs__item--custom-separator': !!$slots.separator }]"
      >
        <span v-if="i > 0 && $slots.separator" class="wk-breadcrumbs__separator" aria-hidden="true"><slot name="separator" /></span>
        <button v-if="entry.kind === 'ellipsis'" type="button" class="wk-breadcrumbs__ellipsis" :aria-label="expandLabel" @click="expand">…</button>
        <slot v-else name="item" :item="entry.item" :index="entry.index" :current="isCurrent(entry.index)">
          <a
            v-if="entry.item.href && !entry.item.disabled && (!isCurrent(entry.index) || currentLink)"
            class="wk-breadcrumbs__link"
            :href="entry.item.href"
            :title="entry.item.title"
            :aria-current="isCurrent(entry.index) ? 'page' : undefined"
          >{{ entry.item.title }}</a>
          <span
            v-else
            :class="['wk-breadcrumbs__link', 'wk-breadcrumbs__link--static', { 'wk-breadcrumbs__link--disabled': entry.item.disabled }]"
            :title="entry.item.title"
            :aria-current="isCurrent(entry.index) ? 'page' : undefined"
            :aria-disabled="entry.item.disabled ? 'true' : undefined"
          >{{ entry.item.title }}</span>
        </slot>
      </li>
    </ol>
  </nav>
</template>
