<script setup lang="ts">
/**
 * WTabs — WAI-ARIA tabs with an *elastic* sliding indicator.
 *
 * - Indicator edges move on different springs (the leading edge is faster than the trailing
 *   edge), so it stretches toward the destination and contracts on arrival.
 * - Keyboard: ←/→ (RTL-aware), Home/End; roving tabindex. `activation="manual"` requires
 *   Enter/Space to select (for panels that are expensive to render).
 * - `orientation="vertical"`: the tabs stack beside the panel (`aria-orientation="vertical"`), ↑/↓
 *   move between them (never mirrored), the indicator runs along the edge next to the panel
 *   (inline-end, so it mirrors in RTL) and panels slide vertically.
 * - `size`: `sm` / `md` / `lg` (default, the M3 spec) — tab height 32 / 40 / 48 px, or 48 / 56 / 64 px
 *   with stacked icons; padding and icon size scale with it.
 * - Overflowing tab bars scroll (sideways, or up/down when vertical) with snap; the active tab is kept in view.
 * - `swipeable`: horizontal swipe on the panel switches tabs on touch devices, while vertical
 *   scrolling stays native (`touch-action: pan-y`).
 * - Direction-aware panel transitions (content slides in from the side you navigated to).
 * - `glass` (or the site-wide setting): the tabs render WGlassTabs, the Liquid Glass tab bar with
 *   its draggable lens, horizontal or vertical. Items, label, activation, orientation, icon layout
 *   (secondary tabs keep inline icons), align, swipeable, slots and events carry over; `size` does
 *   not (the glass tab bar keeps its own heights: 62 px stacked, 48 px inline).
 * - `glassCurvature` (`convex` dome, `concave` dish, `lip` the switch's profile, `saddle` convex
 *   from every direction, or `saddle-inverse`: concave along the bar and convex across it) and
 *   `glassBubble` (the lifted lens's size: `inset`, `onset` or `outset`) shape the lens; every size
 *   works with every curvature.
 */
import { swipeIntent } from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useSlots, watch } from 'vue'
import { useGlass } from '../../composables/useGlass.ts'
import type { GlassPreference } from '../../context.ts'
import WGlassTabs from '../WGlassTabs/WGlassTabs.vue'
import type { TabItem } from './types.ts'
import { densityAttrs, type Density } from '../../utils/density.ts'

defineOptions({ name: 'WTabs' })

const props = withDefaults(
  defineProps<{
    items: TabItem[]
    variant?: 'primary' | 'secondary'
    align?: 'start' | 'center' | 'stretch'
    activation?: 'auto' | 'manual'
    swipeable?: boolean
    /** The nav landmark's accessible name (the pagination's convention: the landmark is named, so a second `nav` on the page stays distinguishable). */
    label?: string
    /** Where item icons go: `stacked` above the label (primary default, 64 px tabs) or `inline` before it (secondary default). */
    iconLayout?: 'stacked' | 'inline'
    /** Tabs in a row above the panel (default) or a column beside it. */
    orientation?: 'horizontal' | 'vertical'
    /** Tab height: `sm` 32 px, `md` 40 px, `lg` 48 px (M3 default); +16 px with stacked icons. */
    size?: 'sm' | 'md' | 'lg'
    /** The tabs' density — half-strength on the fine-grained ladder (compact `md` = the `sm` tab). The glass tab bar keeps its pinned geometry. Unset inherits the nearest `[data-density]`. */
    density?: Density
    /** Liquid Glass tab bar (WGlassTabs, either orientation): `true` adaptive, `'dark'`; `false` opts out of the site-wide setting. */
    glass?: GlassPreference
    /** The glass lens's shape (with `glass`): `convex` (default) magnifies the tab under it through a dome; `concave` is a dish that shrinks it; `lip` is the switch's profile — convex on the outside, concave in the middle, the centre zooming out; `saddle` is convex from every direction — the bar's edge lines wrap outward round the rim — widening the tab along the bar and flattening it across; `saddle-inverse` is concave along the bar and convex across it, narrowing the tab and stretching it tall. At rest the selected pill looks the same for all four. */
    glassCurvature?: 'convex' | 'concave' | 'lip' | 'saddle' | 'saddle-inverse'
    /** The lifted glass lens's size (with `glass`): `inset` (inside the tab), `onset` (its edge on the bar's edge) or `outset` (past the bar's edge). Default: `outset` for every curvature. */
    glassBubble?: 'inset' | 'onset' | 'outset'
  }>(),
  { glassCurvature: 'convex', glassBubble: undefined, variant: 'primary', align: 'start', activation: 'auto', swipeable: true, label: 'Tabs', iconLayout: undefined, orientation: 'horizontal', size: 'lg', density: undefined, glass: undefined },
)
// Unbound = the first enabled tab. The cast keeps `update:modelValue` typed as `string | number`.
const model = defineModel<string | number>({ default: undefined as unknown as string | number })
const emit = defineEmits<{ change: [value: string | number] }>()
defineSlots<{
  default?: (p: { item: TabItem; value: string | number }) => unknown
  tab?: (p: { item: TabItem; selected: boolean }) => unknown
  [key: `panel-${string}`]: (() => unknown) | undefined
}>()

const uid = useId()
const list = ref<HTMLElement | null>(null)
const tabEls = ref<HTMLElement[]>([])
const focusIndex = ref(0)
const direction = ref<'forward' | 'backward'>('forward')
/** Indicator edges in px from the list's edges (left/right, or top/bottom when vertical) and the leading edge. */
const indicator = ref({ start: 0, end: 0, moving: 'none' as 'forward' | 'backward' | 'none' })
/** True until the frame after the first measurement: the indicator appears in place instead of
 * animating in from a full-length bar (measuring forces a style recalc, which would start a transition). */
const settling = ref(true)
const vertical = computed(() => props.orientation === 'vertical')
/** The glass bar (WGlassTabs) replaces the opaque one in either orientation. */
const glassBar = useGlass(() => props.glass)
/** Stacked icons read badly in a column, so vertical tabs default to inline icons. */
const iconMode = computed(() => props.iconLayout ?? (props.variant === 'primary' && !vertical.value ? 'stacked' : 'inline'))

const enabled = computed(() => props.items.filter((i) => !i.disabled))
const selectedIndex = computed(() => Math.max(0, props.items.findIndex((i) => i.value === model.value)))
const selectedItem = computed(() => props.items[selectedIndex.value])

if (model.value === undefined && enabled.value[0]) model.value = enabled.value[0].value

const tabId = (i: number) => `wk-tab-${uid}-${i}`
const panelId = `wk-tabpanel-${uid}`
const slots = useSlots()
// Only reference the panel when it is rendered (a dangling aria-controls is an a11y error).
const hasPanel = computed(() => !!selectedItem.value && !!(slots.default || slots[`panel-${selectedItem.value.value}`]))

function select(index: number, focus = true) {
  const item = props.items[index]
  if (!item || item.disabled) return
  direction.value = index >= selectedIndex.value ? 'forward' : 'backward'
  focusIndex.value = index
  if (item.value !== model.value) {
    model.value = item.value
    emit('change', item.value)
  }
  if (focus) tabEls.value[index]?.focus()
}

function nextEnabled(from: number, step: 1 | -1): number {
  const n = props.items.length
  for (let k = 1; k <= n; k++) {
    const i = (from + step * k + n) % n
    if (!props.items[i]?.disabled) return i
  }
  return from
}

function onKeydown(e: KeyboardEvent, index: number) {
  const rtl = list.value ? getComputedStyle(list.value).direction === 'rtl' : false
  let target: number | null = null
  // The arrows along the tab axis move (a vertical list ignores ←/→, so they still scroll the page).
  if (vertical.value ? e.key === 'ArrowDown' : e.key === 'ArrowRight') target = nextEnabled(index, rtl && !vertical.value ? -1 : 1)
  else if (vertical.value ? e.key === 'ArrowUp' : e.key === 'ArrowLeft') target = nextEnabled(index, rtl && !vertical.value ? 1 : -1)
  else if (e.key === 'Home') target = nextEnabled(-1, 1)
  else if (e.key === 'End') target = nextEnabled(props.items.length, -1)
  else if ((e.key === 'Enter' || e.key === ' ') && props.activation === 'manual') {
    e.preventDefault()
    select(index)
    return
  }
  if (target === null) return
  e.preventDefault()
  focusIndex.value = target
  if (props.activation === 'auto') select(target)
  else tabEls.value[target]?.focus()
}

function measure() {
  const el = tabEls.value[selectedIndex.value]
  const host = list.value
  if (!el || !host) return
  // Along the tab axis: x (physical, from offsetLeft) or y.
  let start = vertical.value ? el.offsetTop : el.offsetLeft
  let length = vertical.value ? el.offsetHeight : el.offsetWidth
  if (props.variant === 'primary') {
    // Primary: the indicator hugs the label (its width, or its height in a column).
    const label = el.querySelector<HTMLElement>('.wk-tabs__label')
    if (label) {
      const inset = Math.max(0, (length - (vertical.value ? label.offsetHeight : label.offsetWidth)) / 2 - 2)
      start += inset
      length -= inset * 2
    }
  }
  const end = (vertical.value ? host.scrollHeight : host.scrollWidth) - (start + length)
  const moving = start > indicator.value.start ? 'forward' : start < indicator.value.start ? 'backward' : 'none'
  indicator.value = { start, end, moving }
  el.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
}

watch(selectedIndex, (i) => {
  focusIndex.value = i
  void nextTick(measure)
})
watch(() => [props.items, props.variant, props.orientation, props.size, props.iconLayout], () => nextTick(measure), { deep: true })
let resizeObserver: ResizeObserver | undefined
function observe() {
  resizeObserver?.disconnect()
  resizeObserver = undefined
  if (list.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => measure())
    resizeObserver.observe(list.value)
  }
}
onMounted(() => {
  focusIndex.value = selectedIndex.value
  measure()
  requestAnimationFrame(() => requestAnimationFrame(() => (settling.value = false)))
  observe()
})
// Glass switched off (or on) at runtime: the opaque bar's list appears (or goes) after mount.
watch(glassBar, () =>
  nextTick(() => {
    measure()
    observe()
  }),
)
onBeforeUnmount(() => resizeObserver?.disconnect())

/* swipe between panels */
let swipe: { x: number; y: number; t: number; id: number } | null = null
function onPanelDown(e: PointerEvent) {
  if (!props.swipeable || e.pointerType === 'mouse' || swipe) return // one finger owns the swipe
  swipe = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId }
}
function onPanelCancel(e: PointerEvent) {
  if (swipe?.id === e.pointerId) swipe = null
}
function onPanelUp(e: PointerEvent) {
  if (!swipe || swipe.id !== e.pointerId) return
  const dir = swipeIntent(e.clientX - swipe.x, e.clientY - swipe.y, e.timeStamp - swipe.t)
  swipe = null
  if (!dir) return
  const rtl = list.value ? getComputedStyle(list.value).direction === 'rtl' : false
  const forward = (dir < 0) !== rtl
  const target = nextEnabled(selectedIndex.value, forward ? 1 : -1)
  if ((forward && target > selectedIndex.value) || (!forward && target < selectedIndex.value)) select(target, false)
}
</script>

<template>
  <WGlassTabs
    v-if="glassBar"
    v-model="model"
    :items="items"
    :label="label"
    :activation="activation"
    :icon-layout="iconLayout ?? (variant === 'secondary' ? 'inline' : undefined)"
    :orientation="orientation"
    :swipeable="swipeable"
    :align="align"
    :tint="glassBar"
    :curvature="glassCurvature"
    :bubble="glassBubble"
    @change="emit('change', $event)"
  >
    <template v-for="(_, name) in $slots" #[name]="p">
      <slot :name="(name as 'default')" v-bind="(p as any) ?? {}" />
    </template>
  </WGlassTabs>
  <div
    v-else
    v-bind="densityAttrs(density)"
    :class="[
      'wk-tabs',
      `wk-tabs--${variant}`,
      `wk-tabs--align-${align}`,
      {
        [`wk-tabs--icons-${iconMode}`]: items.some((i) => i.icon),
        'wk-tabs--vertical': vertical,
        [`wk-tabs--${size}`]: size !== 'lg',
      },
    ]"
  >
    <div
      ref="list"
      class="wk-tabs__list"
      role="tablist"
      :aria-label="label"
      :aria-orientation="vertical ? 'vertical' : undefined"
      :data-moving="indicator.moving"
      :data-settling="settling ? '' : undefined"
      :style="vertical ? { '--_t': `${indicator.start}px`, '--_b': `${indicator.end}px` } : { '--_l': `${indicator.start}px`, '--_r': `${indicator.end}px` }"
    >
      <button
        v-for="(item, i) in items"
        :id="tabId(i)"
        :key="item.value"
        ref="tabEls"
        type="button"
        role="tab"
        class="wk-tabs__tab"
        :aria-selected="i === selectedIndex ? 'true' : 'false'"
        :aria-controls="hasPanel ? panelId : undefined"
        :aria-disabled="item.disabled ? 'true' : undefined"
        :tabindex="i === focusIndex ? 0 : -1"
        @click="select(i)"
        @keydown="onKeydown($event, i)"
      >
        <slot name="tab" :item="item" :selected="i === selectedIndex">
          <span class="wk-tabs__label">
            <template v-if="item.icon">
              <span class="wk-tabs__icon" aria-hidden="true" v-html="item.icon" />
              <!-- With an icon, label + badge stay together on one row when the icon stacks above. -->
              <span class="wk-tabs__text"
                >{{ item.label }}<span v-if="item.badge !== undefined" class="wk-tabs__badge">{{ item.badge }}</span></span
              >
            </template>
            <template v-else
              >{{ item.label }}<span v-if="item.badge !== undefined" class="wk-tabs__badge">{{ item.badge }}</span></template
            >
          </span>
        </slot>
      </button>
      <span class="wk-tabs__indicator" aria-hidden="true" />
    </div>
    <div
      v-if="selectedItem && hasPanel"
      :id="panelId"
      class="wk-tabs__panels"
      role="tabpanel"
      tabindex="0"
      :aria-labelledby="tabId(selectedIndex)"
      @pointerdown="onPanelDown"
      @pointerup="onPanelUp"
      @pointercancel="onPanelCancel"
    >
      <Transition :name="`wk-tabs-${direction}`" mode="out-in">
        <div :key="selectedItem.value" class="wk-tabs__panel">
          <slot :name="`panel-${selectedItem.value}`">
            <slot :item="selectedItem" :value="selectedItem.value" />
          </slot>
        </div>
      </Transition>
    </div>
  </div>
</template>
