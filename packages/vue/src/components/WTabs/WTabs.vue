<script setup lang="ts">
/**
 * WTabs — WAI-ARIA tabs with an *elastic* sliding indicator.
 *
 * - Indicator edges move on different springs (the leading edge is faster than the trailing
 *   edge), so it stretches toward the destination and contracts on arrival.
 * - Keyboard: ←/→ (RTL-aware), Home/End; roving tabindex. `activation="manual"` requires
 *   Enter/Space to select (for panels that are expensive to render).
 * - Overflowing tab bars scroll horizontally with snap; the active tab is kept in view.
 * - `swipeable`: horizontal swipe on the panel switches tabs on touch devices, while vertical
 *   scrolling stays native (`touch-action: pan-y`).
 * - Direction-aware panel transitions (content slides in from the side you navigated to).
 */
import { swipeIntent } from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useSlots, watch } from 'vue'
import type { TabItem } from './types.ts'

defineOptions({ name: 'WTabs' })

const props = withDefaults(
  defineProps<{
    items: TabItem[]
    variant?: 'primary' | 'secondary'
    align?: 'start' | 'center' | 'stretch'
    activation?: 'auto' | 'manual'
    swipeable?: boolean
    label?: string
    /** Where item icons go: `stacked` above the label (primary default, 64 px tabs) or `inline` before it (secondary default). */
    iconLayout?: 'stacked' | 'inline'
  }>(),
  { variant: 'primary', align: 'start', activation: 'auto', swipeable: true, label: undefined, iconLayout: undefined },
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
const indicator = ref({ left: 0, right: 0, moving: 'none' as 'left' | 'right' | 'none' })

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
  if (e.key === 'ArrowRight') target = nextEnabled(index, rtl ? -1 : 1)
  else if (e.key === 'ArrowLeft') target = nextEnabled(index, rtl ? 1 : -1)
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
  let left = el.offsetLeft
  let width = el.offsetWidth
  if (props.variant === 'primary') {
    const label = el.querySelector<HTMLElement>('.wk-tabs__label')
    if (label) {
      const inset = Math.max(0, (width - label.offsetWidth) / 2 - 2)
      left += inset
      width -= inset * 2
    }
  }
  const right = host.scrollWidth - (left + width)
  const moving = left > indicator.value.left ? 'right' : left < indicator.value.left ? 'left' : 'none'
  indicator.value = { left, right, moving }
  el.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
}

watch(selectedIndex, (i) => {
  focusIndex.value = i
  void nextTick(measure)
})
watch(() => [props.items, props.variant], () => nextTick(measure), { deep: true })
let resizeObserver: ResizeObserver | undefined
onMounted(() => {
  focusIndex.value = selectedIndex.value
  measure()
  if (list.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => measure())
    resizeObserver.observe(list.value)
  }
})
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
  <div
    :class="[
      'wk-tabs',
      `wk-tabs--${variant}`,
      `wk-tabs--align-${align}`,
      { [`wk-tabs--icons-${iconLayout ?? (variant === 'primary' ? 'stacked' : 'inline')}`]: items.some((i) => i.icon) },
    ]"
  >
    <div
      ref="list"
      class="wk-tabs__list"
      role="tablist"
      :aria-label="label"
      :data-moving="indicator.moving"
      :style="{ '--_l': `${indicator.left}px`, '--_r': `${indicator.right}px` }"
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
