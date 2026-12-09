<script setup lang="ts" generic="T extends BreadcrumbItem">
/**
 * WBreadcrumbs — where the current page sits in the hierarchy.
 *
 *  - `<nav aria-label="Breadcrumb">` with an ordered list. The last item is the current page
 *    (`aria-current="page"`, not a link) unless it has a link and `currentLink` is set.
 *  - Links: `href`, or `to` for client-side routing — rendered with `NuxtLink` / `RouterLink` when
 *    the app registers one, otherwise as `<a href>` (string `to`).
 *  - Icons: `icon` (inline SVG) before the title; `hideTitle` makes an icon-only crumb (such as
 *    Home) whose title stays the accessible name. The `prepend` slot renders before the trail.
 *  - Separators are drawn with CSS, so screen readers don't read "slash" between items. A custom
 *    separator goes in the `separator` prop (text) or slot. In RTL the default chevron mirrors.
 *  - Collapsing: `maxItems` (a number) collapses the middle of longer trails into a "…" button;
 *    `maxItems="auto"` measures the crumbs and collapses only as many as needed to fit one line,
 *    again on every resize (the server / first render shows every crumb).
 *  - `collapse="expand"` (default): "…" reveals the whole trail and focuses the first revealed
 *    crumb. `collapse="menu"`: "…" opens a menu of the hidden crumbs — real links, so middle-click,
 *    "open in new tab" and router navigation keep working.
 *  - The `item` slot renders each crumb (`{ item, index, current }`).
 *  - Long titles truncate (`maxItemWidth`, default 24ch); the full text stays in the accessible
 *    name and tooltip, and a truncated link shows it in full while it has keyboard focus.
 */
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref, resolveDynamicComponent, watch, type Component } from 'vue'
import WMenu from '../WMenu/WMenu.vue'
import type { MenuItem } from '../WMenu/types.ts'

export interface BreadcrumbItem {
  title: string
  href?: string
  /** Router location — rendered with NuxtLink / RouterLink when available. */
  to?: string | Record<string, unknown>
  disabled?: boolean
  /** Inline SVG markup shown before the title. */
  icon?: string
  /** Icon-only crumb: the title is visually hidden but remains the accessible name. */
  hideTitle?: boolean
}

defineOptions({ name: 'WBreadcrumbs' })

const props = withDefaults(
  defineProps<{
    items: T[]
    /** Text between items. Default: a chevron (mirrored in RTL). */
    separator?: string
    /** Collapse the middle of trails longer than this; `auto` collapses only what doesn't fit. */
    maxItems?: number | 'auto'
    /** Items kept at the start / end when collapsed. */
    itemsBeforeCollapse?: number
    itemsAfterCollapse?: number
    /** What "…" does: reveal the whole trail, or open a menu of the hidden crumbs. */
    collapse?: 'expand' | 'menu'
    /** Accessible name of the navigation landmark. */
    label?: string
    /** Accessible name of the "…" button. */
    expandLabel?: string
    /** Render the last item as a link too (when it has `href` / `to`). */
    currentLink?: boolean
    /** Truncation width of a crumb (any CSS length). */
    maxItemWidth?: string
  }>(),
  {
    separator: undefined,
    maxItems: undefined,
    itemsBeforeCollapse: 1,
    itemsAfterCollapse: 1,
    collapse: 'expand',
    label: 'Breadcrumb',
    expandLabel: 'Show path',
    maxItemWidth: undefined,
  },
)
const emit = defineEmits<{ expand: [] }>()
defineSlots<{
  item?: (p: { item: T; index: number; current: boolean }) => unknown
  separator?: () => unknown
  prepend?: () => unknown
}>()

// Router links: NuxtLink / RouterLink if the app registered one (resolved without warnings).
const routerLink = ((): Component | null => {
  for (const name of ['NuxtLink', 'RouterLink']) {
    const c = resolveDynamicComponent(name)
    if (typeof c !== 'string') return c as Component
  }
  return null
})()
const isCurrent = (index: number) => index === props.items.length - 1
const linkable = (item: T, index: number) => (item.href || item.to) && !item.disabled && (!isCurrent(index) || props.currentLink)
const linkTag = (item: T): Component | 'a' => (item.to && routerLink ? routerLink : 'a')
const linkProps = (item: T) => (item.to && routerLink ? { to: item.to } : { href: item.href ?? (typeof item.to === 'string' ? item.to : undefined) })

/* ── collapsing ── */
const expanded = ref(false)
const nav = ref<HTMLElement | null>(null)
const list = ref<HTMLOListElement | null>(null)
const auto = computed(() => props.maxItems === 'auto')
const maxHidden = computed(() => Math.max(0, props.items.length - props.itemsBeforeCollapse - props.itemsAfterCollapse))
const autoHidden = ref(0)
const measuring = ref(false)
/** How many middle crumbs are hidden right now. */
const hiddenCount = computed(() => {
  if (expanded.value || measuring.value) return 0
  if (auto.value) return Math.min(autoHidden.value, maxHidden.value)
  return typeof props.maxItems === 'number' && props.items.length > props.maxItems ? maxHidden.value : 0
})
type Entry = { kind: 'item'; item: T; index: number } | { kind: 'ellipsis' }
const entries = computed<Entry[]>(() => {
  const all = props.items.map((item, index) => ({ kind: 'item' as const, item, index }))
  const h = hiddenCount.value
  if (!h) return all
  const b = props.itemsBeforeCollapse
  return [...all.slice(0, b), { kind: 'ellipsis' }, ...all.slice(b + h)]
})
const hiddenItems = computed(() => props.items.slice(props.itemsBeforeCollapse, props.itemsBeforeCollapse + hiddenCount.value))
const menuItems = computed<MenuItem[]>(() =>
  hiddenItems.value.map((item, i) => ({ value: props.itemsBeforeCollapse + i, label: item.title, icon: item.icon, disabled: item.disabled || !(item.href || item.to) })),
)

// auto: measure every crumb once (all rendered, unshrunk), then fit arithmetically on resize.
let widths: number[] = []
let ellipsisWidth = 40
let gap = 0
async function measure() {
  if (!auto.value || !list.value) return
  measuring.value = true
  await nextTick()
  const el = list.value
  if (!el) return
  widths = [...el.querySelectorAll<HTMLElement>(':scope > .wk-breadcrumbs__item:not(.wk-breadcrumbs__item--probe)')].map((li) => li.getBoundingClientRect().width)
  ellipsisWidth = el.querySelector<HTMLElement>(':scope > .wk-breadcrumbs__item--probe')?.getBoundingClientRect().width || ellipsisWidth
  gap = parseFloat(getComputedStyle(el).columnGap) || 0
  measuring.value = false
  fit()
}
function fit() {
  const el = list.value
  if (!auto.value || !el || widths.length !== props.items.length) return
  const avail = el.clientWidth
  const sum = (ws: number[]) => ws.reduce((a, b) => a + b, 0) + gap * Math.max(0, ws.length - 1)
  const b = props.itemsBeforeCollapse
  let hidden = 0
  while (hidden < maxHidden.value && sum(hidden ? [...widths.slice(0, b), ellipsisWidth, ...widths.slice(b + hidden)] : widths) > avail + 0.5) hidden++
  autoHidden.value = hidden
}
let ro: ResizeObserver | null = null
onMounted(() => {
  void measure()
  if (typeof ResizeObserver !== 'undefined' && nav.value) {
    let lastWidth = -1
    ro = new ResizeObserver(([entry]) => {
      const w = entry?.contentRect.width ?? 0
      if (w !== lastWidth) (lastWidth = w), fit()
    })
    ro.observe(nav.value)
  }
  // Web fonts change the crumbs' widths once they arrive.
  void document.fonts?.ready.then(() => measure())
})
onBeforeUnmount(() => ro?.disconnect())
watch(
  () => [auto.value, props.items.map((i) => `${i.title}|${i.icon ? 1 : 0}|${i.hideTitle ? 1 : 0}`).join('\n')],
  () => {
    expanded.value = false
    void measure()
  },
)

async function expand() {
  expanded.value = true
  emit('expand')
  await nextTick()
  // Focus the first revealed crumb: its link, or any focusable inside a custom `item` slot; a
  // static crumb gets a temporary tabindex so focus never falls back to <body>.
  const li = list.value?.children[props.itemsBeforeCollapse] as HTMLElement | undefined
  if (!li) return
  const target = li.querySelector<HTMLElement>('a[href], button, [tabindex]:not([tabindex="-1"])') ?? li.querySelector<HTMLElement>('.wk-breadcrumbs__link') ?? li
  if (!target.matches('a[href], button, [tabindex]')) {
    target.tabIndex = -1
    target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true })
  }
  target.focus()
}

/* ── menu mode: crumbs in the menu are real links (pointer clicks, middle-click, "open in new tab");
   keyboard selection navigates the same way the link would — the menu has closed by then. ── */
const menuOpen = ref(false)
const router = (getCurrentInstance()?.appContext.config.globalProperties as { $router?: { push: (to: unknown) => unknown } } | undefined)?.$router
let pointerOnLink = false
function onMenuSelect(index: string | number) {
  if (pointerOnLink) {
    pointerOnLink = false // the pointer already followed the link itself
    return
  }
  const item = props.items[Number(index)]
  if (!item) return
  if (item.to && routerLink && router) void router.push(item.to)
  else {
    const href = item.href ?? (typeof item.to === 'string' ? item.to : undefined)
    if (href) location.assign(href)
  }
}
</script>

<template>
  <nav ref="nav" class="wk-breadcrumbs" :aria-label="label" :data-separator="$slots.separator ? undefined : separator" :style="maxItemWidth ? { '--wk-breadcrumbs-item-max-width': maxItemWidth } : undefined">
    <span v-if="$slots.prepend" class="wk-breadcrumbs__prepend"><slot name="prepend" /></span>
    <ol
      ref="list"
      :class="['wk-breadcrumbs__list', { 'wk-breadcrumbs__list--auto': auto && !expanded, 'wk-breadcrumbs__list--measuring': measuring }]"
      :style="separator && !$slots.separator ? { '--wk-breadcrumbs-separator': JSON.stringify(separator) } : undefined"
    >
      <li
        v-for="(entry, i) in entries"
        :key="entry.kind === 'item' ? entry.index : 'ellipsis'"
        :class="['wk-breadcrumbs__item', { 'wk-breadcrumbs__item--custom-separator': !!$slots.separator, 'wk-breadcrumbs__item--ellipsis': entry.kind === 'ellipsis' }]"
      >
        <span v-if="i > 0 && $slots.separator" class="wk-breadcrumbs__separator" aria-hidden="true"><slot name="separator" /></span>
        <template v-if="entry.kind === 'ellipsis'">
          <WMenu v-if="collapse === 'menu'" v-model:open="menuOpen" :items="menuItems" :label="expandLabel" @select="onMenuSelect">
            <template #activator="{ props: a }">
              <button type="button" class="wk-breadcrumbs__ellipsis" :aria-label="expandLabel" v-bind="a">…</button>
            </template>
            <template #item="{ item: m }">
              <span v-if="m.icon" class="wk-menu__icon" aria-hidden="true" v-html="m.icon" />
              <component
                :is="linkTag(items[Number(m.value)]!)"
                v-if="!m.disabled"
                v-bind="linkProps(items[Number(m.value)]!)"
                class="wk-menu__label wk-breadcrumbs__menu-link"
                tabindex="-1"
                @click="pointerOnLink = $event.isTrusted"
              >{{ m.label }}</component>
              <span v-else class="wk-menu__label">{{ m.label }}</span>
            </template>
          </WMenu>
          <button v-else type="button" class="wk-breadcrumbs__ellipsis" :aria-label="expandLabel" @click="expand">…</button>
        </template>
        <slot v-else name="item" :item="entry.item" :index="entry.index" :current="isCurrent(entry.index)">
          <component
            :is="linkTag(entry.item)"
            v-if="linkable(entry.item, entry.index)"
            v-bind="linkProps(entry.item)"
            :class="['wk-breadcrumbs__link', { 'wk-breadcrumbs__link--icon-only': entry.item.hideTitle && entry.item.icon }]"
            :title="entry.item.title"
            :aria-current="isCurrent(entry.index) ? 'page' : undefined"
          >
            <span v-if="entry.item.icon" class="wk-breadcrumbs__icon" aria-hidden="true" v-html="entry.item.icon" />
            <span :class="entry.item.hideTitle && entry.item.icon ? 'wk-visually-hidden' : 'wk-breadcrumbs__text'">{{ entry.item.title }}</span>
          </component>
          <span
            v-else
            :class="[
              'wk-breadcrumbs__link',
              'wk-breadcrumbs__link--static',
              { 'wk-breadcrumbs__link--disabled': entry.item.disabled, 'wk-breadcrumbs__link--icon-only': entry.item.hideTitle && entry.item.icon },
            ]"
            :title="entry.item.title"
            :aria-current="isCurrent(entry.index) ? 'page' : undefined"
            :aria-disabled="entry.item.disabled ? 'true' : undefined"
          >
            <span v-if="entry.item.icon" class="wk-breadcrumbs__icon" aria-hidden="true" v-html="entry.item.icon" />
            <span :class="entry.item.hideTitle && entry.item.icon ? 'wk-visually-hidden' : 'wk-breadcrumbs__text'">{{ entry.item.title }}</span>
          </span>
        </slot>
      </li>
      <!-- auto mode: an invisible "…" measured alongside the crumbs -->
      <li v-if="measuring" class="wk-breadcrumbs__item wk-breadcrumbs__item--probe" aria-hidden="true">
        <span class="wk-breadcrumbs__ellipsis">…</span>
      </li>
    </ol>
  </nav>
</template>
