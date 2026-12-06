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
import { computed, nextTick, onMounted, ref, useId, watch } from 'vue'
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
  }>(),
  { variant: 'primary', align: 'start', activation: 'auto', swipeable: true, label: undefined },
)
const model = defineModel<string | number>()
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
onMounted(() => {
  focusIndex.value = selectedIndex.value
  measure()
  if (list.value && typeof ResizeObserver !== 'undefined') new ResizeObserver(() => measure()).observe(list.value)
})

/* swipe between panels */
let swipe: { x: number; y: number; t: number } | null = null
function onPanelDown(e: PointerEvent) {
  if (!props.swipeable || e.pointerType === 'mouse') return
  swipe = { x: e.clientX, y: e.clientY, t: performance.now() }
}
function onPanelUp(e: PointerEvent) {
  if (!swipe) return
  const dx = e.clientX - swipe.x
  const dy = e.clientY - swipe.y
  const dt = performance.now() - swipe.t
  swipe = null
  if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5 || dt > 600) return
  const rtl = list.value ? getComputedStyle(list.value).direction === 'rtl' : false
  const forward = (dx < 0) !== rtl
  const target = nextEnabled(selectedIndex.value, forward ? 1 : -1)
  if ((forward && target > selectedIndex.value) || (!forward && target < selectedIndex.value)) select(target, false)
}
</script>

<template>
  <div :class="['wk-tabs', `wk-tabs--${variant}`, `wk-tabs--align-${align}`]">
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
        :aria-controls="panelId"
        :aria-disabled="item.disabled ? 'true' : undefined"
        :tabindex="i === focusIndex ? 0 : -1"
        @click="select(i)"
        @keydown="onKeydown($event, i)"
      >
        <slot name="tab" :item="item" :selected="i === selectedIndex">
          <span class="wk-tabs__label">
            {{ item.label }}
            <span v-if="item.badge !== undefined" class="wk-tabs__badge">{{ item.badge }}</span>
          </span>
        </slot>
      </button>
      <span class="wk-tabs__indicator" aria-hidden="true" />
    </div>
    <div
      v-if="selectedItem && ($slots.default || $slots[`panel-${selectedItem.value}`])"
      :id="panelId"
      class="wk-tabs__panels"
      role="tabpanel"
      tabindex="0"
      :aria-labelledby="tabId(selectedIndex)"
      @pointerdown="onPanelDown"
      @pointerup="onPanelUp"
      @pointercancel="swipe = null"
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

<style>
@layer wavekit.components {
  .wk-tabs { font-family: var(--wk-font-sans); color: var(--wk-color-on-surface); min-inline-size: 0; }
  .wk-tabs__list {
    position: relative;
    display: flex;
    overflow-x: auto;
    scroll-snap-type: x proximity;
    scrollbar-width: none;
    border-block-end: 1px solid var(--wk-color-surface-variant);
    -webkit-overflow-scrolling: touch;
  }
  .wk-tabs__list::-webkit-scrollbar { display: none; }
  .wk-tabs--align-center .wk-tabs__list { justify-content: safe center; }
  .wk-tabs--align-stretch .wk-tabs__tab { flex: 1; }
  .wk-tabs__tab {
    position: relative;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-block-size: var(--wk-target-min);
    padding: 0 16px;
    border: 0;
    background: transparent;
    color: var(--wk-color-on-surface-variant);
    font: inherit;
    font-size: var(--wk-type-title-sm-size);
    font-weight: var(--wk-type-title-sm-weight);
    letter-spacing: var(--wk-type-title-sm-tracking);
    white-space: nowrap;
    cursor: pointer;
    scroll-snap-align: center;
    outline: none;
    -webkit-tap-highlight-color: transparent;
    transition: color var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  .wk-tabs__tab::before {
    content: '';
    position: absolute;
    inset: 0;
    background-color: currentColor;
    opacity: 0;
    transition: opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  @media (hover: hover) { .wk-tabs__tab:not([aria-disabled='true']):hover::before { opacity: var(--wk-state-hover); } }
  .wk-tabs__tab:active::before { opacity: var(--wk-state-pressed); }
  .wk-tabs__tab:focus-visible { outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color); outline-offset: calc(var(--wk-focus-ring-width) * -1); }
  .wk-tabs__tab[aria-selected='true'] { color: var(--wk-color-primary); }
  .wk-tabs--secondary .wk-tabs__tab[aria-selected='true'] { color: var(--wk-color-on-surface); }
  .wk-tabs__tab[aria-disabled='true'] { opacity: 0.38; cursor: not-allowed; }
  .wk-tabs__label { display: inline-flex; align-items: center; gap: 6px; transition: transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial); }
  .wk-tabs__tab:active .wk-tabs__label { transform: scale(0.95); }
  .wk-tabs__badge {
    min-inline-size: 16px;
    padding: 0 4px;
    border-radius: var(--wk-radius-full);
    background-color: var(--wk-color-error);
    color: var(--wk-color-on-error);
    font-size: var(--wk-type-label-sm-size);
    line-height: 16px;
    text-align: center;
  }

  /* Elastic indicator: the leading edge uses a faster spring than the trailing edge. */
  .wk-tabs__indicator {
    position: absolute;
    inset-block-end: 0;
    left: var(--_l);
    right: var(--_r);
    block-size: 3px;
    border-radius: 3px 3px 0 0;
    background-color: var(--wk-color-primary);
    pointer-events: none;
    --_fast: var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial);
    --_slow: var(--wk-spring-slow-spatial-duration) var(--wk-spring-default-spatial);
    transition: left var(--_slow), right var(--_slow);
  }
  .wk-tabs__list[data-moving='right'] .wk-tabs__indicator { transition: left var(--_slow), right var(--_fast); }
  .wk-tabs__list[data-moving='left'] .wk-tabs__indicator { transition: left var(--_fast), right var(--_slow); }
  .wk-tabs--secondary .wk-tabs__indicator { block-size: 2px; border-radius: 0; }

  .wk-tabs__panels { position: relative; overflow: hidden; touch-action: pan-y; outline: none; }
  .wk-tabs__panels:focus-visible { outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color); outline-offset: 2px; }
  .wk-tabs__panel { padding-block: 16px; }
  .wk-tabs-forward-enter-active, .wk-tabs-backward-enter-active { transition: transform var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial), opacity var(--wk-duration-short4) linear; }
  .wk-tabs-forward-leave-active, .wk-tabs-backward-leave-active { transition: transform var(--wk-duration-short3) var(--wk-ease-emphasized-accelerate), opacity var(--wk-duration-short3) linear; }
  .wk-tabs-forward-enter-from, .wk-tabs-backward-leave-to { opacity: 0; transform: translateX(var(--wk-animate-distance)); }
  .wk-tabs-forward-leave-to, .wk-tabs-backward-enter-from { opacity: 0; transform: translateX(calc(var(--wk-animate-distance) * -1)); }
  @media (prefers-reduced-motion: reduce) { .wk-tabs__indicator { transition-duration: 0ms !important; } }
  [data-wk-reduced-motion='true'] .wk-tabs__indicator { transition-duration: 0ms !important; }
}
</style>
