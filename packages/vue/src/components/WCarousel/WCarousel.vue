<script setup lang="ts">
/**
 * WCarousel — M3 carousel: a scrolling collection of visual items (images, cards).
 *
 * Layouts: `multi-browse` (large → medium → small items, mirrored at the end), `hero` (one large
 * item and a peek; `align="center"` peeks on both sides), `uncontained` (equal items cut off at the
 * edge) and `full-screen` (one edge-to-edge item at a time, scrolling vertically).
 *
 * Built on native scrolling: touch, trackpads, wheel+shift, snapping and assistive tech work as usual.
 * Items keep uniform slots; only their *mask* resizes as they move through the keylines (computed in
 * `@wavekit/core`, applied per frame without re-rendering). Labels fade out as items shrink.
 *
 * Accessibility: a labelled `region` (`aria-roledescription="carousel"`) whose scroller is focusable;
 * every item is a `group` "slide" named by its label or "n of total". Arrow keys move one item
 * (mirrored in RTL; Up/Down for full-screen), Home/End jump to the ends. Focusing a masked item
 * brings it into the large position. Mice can drag to scroll; `controls` adds previous/next buttons.
 * `clickable` items (or items with `href`) get a full-size stretched button/link and emit `select`.
 */
import {
  carouselArrangement,
  carouselFrames,
  carouselIndexAt,
  carouselScrollFor,
  createDragSession,
  getDirection,
  suppressNextClick,
  type CarouselLayout,
} from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'
import WButton from '../WButton/WButton.vue'

export interface CarouselItem {
  key?: string | number
  src?: string
  /** Image description; '' (default) marks it decorative. */
  alt?: string
  label?: string
  supportingText?: string
  href?: string
  disabled?: boolean
}

defineOptions({ name: 'WCarousel' })

const props = withDefaults(
  defineProps<{
    items?: CarouselItem[]
    layout?: CarouselLayout
    /** Hero only: focal item at the start (peek after) or centred (peek on both sides). */
    align?: 'start' | 'center'
    /** Preferred large item width (px). Multi-browse lets it flex to fill the viewport exactly. */
    itemWidth?: number
    /** Small item width (px), 40–56. */
    smallWidth?: number
    gap?: number
    /** Carousel height (number = px). Full-screen defaults to filling its container. */
    height?: number | string
    /** Accessible name of the carousel region. */
    label?: string
    /** Snap to items. Default: on, except for `uncontained`. */
    snap?: boolean
    /** Items are actionable: each gets a stretched button and emits `select`. */
    clickable?: boolean
    /** Show previous / next buttons. */
    controls?: boolean
    prevLabel?: string
    nextLabel?: string
  }>(),
  {
    items: () => [],
    layout: 'multi-browse',
    align: 'start',
    itemWidth: 240,
    smallWidth: 56,
    gap: 8,
    height: undefined,
    label: 'Carousel',
    snap: undefined,
    clickable: false,
    controls: false,
    prevLabel: 'Previous',
    nextLabel: 'Next',
  },
)
const emit = defineEmits<{ select: [item: CarouselItem, index: number]; change: [index: number] }>()
defineSlots<{ item?: (p: { item: CarouselItem; index: number }) => unknown }>()

const reduced = useReducedMotion()
const root = ref<HTMLElement | null>(null)
const track = ref<HTMLElement | null>(null)
const viewport = ref(0)
const rtl = ref(false)
const index = ref(0)
const atStart = ref(true)
const atEnd = ref(false)
const vertical = computed(() => props.layout === 'full-screen')

const arrangement = computed(() =>
  carouselArrangement(props.layout, {
    size: viewport.value,
    itemSize: props.itemWidth,
    smallSize: props.smallWidth,
    gap: props.gap,
    align: props.align,
  }),
)
const snapping = computed(() => props.snap ?? props.layout !== 'uncontained')
const px = (v: number) => `${Math.round(v * 100) / 100}px`
const rootStyle = computed(() => {
  const a = arrangement.value
  const h = props.height ?? (vertical.value ? undefined : props.layout === 'hero' ? 300 : 220)
  return {
    '--_L': vertical.value ? undefined : px(a.large),
    '--_gap': px(a.gap),
    '--_pad': px(a.pad),
    '--_h': h === undefined ? undefined : typeof h === 'number' ? `${h}px` : h,
  }
})

function slots(): HTMLElement[] {
  return track.value ? [...track.value.querySelectorAll<HTMLElement>(':scope > .wk-carousel__item')] : []
}
/** Logical scroll offset (≥ 0 in RTL too) along the carousel axis. */
function scrollPos(): number {
  const t = track.value
  if (!t) return 0
  return vertical.value ? t.scrollTop : Math.abs(t.scrollLeft)
}
function maxScroll(): number {
  const t = track.value
  if (!t) return 0
  return Math.max(0, vertical.value ? t.scrollHeight - t.clientHeight : t.scrollWidth - t.clientWidth)
}
function pageSize(): number {
  const t = track.value
  return vertical.value ? t?.clientHeight || 1 : arrangement.value.step
}

/* ── per-frame masking (no re-render) ── */
function apply() {
  const t = track.value
  if (!t) return
  const s = scrollPos()
  const els = slots()
  if (!vertical.value) {
    const frames = carouselFrames(arrangement.value, els.length, s)
    els.forEach((el, i) => {
      const f = frames[i]!
      el.style.setProperty('--_x', px(f.offset))
      el.style.setProperty('--_s', px(f.size))
      el.style.setProperty('--_p', String(Math.round(f.progress * 1000) / 1000))
    })
  }
  const max = maxScroll()
  atStart.value = s <= 1
  atEnd.value = s >= max - 1
  const i = vertical.value ? Math.round(s / pageSize()) : carouselIndexAt(arrangement.value, els.length, s)
  if (i !== index.value) {
    index.value = i
    emit('change', i)
  }
}
let raf = 0
function schedule() {
  if (raf || typeof requestAnimationFrame === 'undefined') return apply()
  raf = requestAnimationFrame(() => {
    raf = 0
    apply()
  })
}

function measure() {
  const t = track.value
  if (!t) return
  viewport.value = vertical.value ? 0 : t.clientWidth
}
let ro: ResizeObserver | null = null
onMounted(() => {
  rtl.value = getDirection(root.value) === 'rtl'
  measure()
  if (typeof ResizeObserver !== 'undefined' && track.value) {
    ro = new ResizeObserver(() => measure())
    ro.observe(track.value)
  }
  void nextTick(apply)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  if (raf && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(raf)
})
watch([arrangement, () => props.items.length], () => void nextTick(apply), { flush: 'post' })

/* ── navigation ── */
function scrollToOffset(offset: number, smooth = true) {
  const t = track.value
  if (!t) return
  const v = Math.max(0, Math.min(maxScroll(), offset))
  const behavior: ScrollBehavior = smooth && !reduced.value ? 'smooth' : 'auto'
  if (vertical.value) t.scrollTo?.({ top: v, behavior })
  else t.scrollTo?.({ left: rtl.value ? -v : v, behavior })
  // jsdom / browsers without scrollTo options
  if (!t.scrollTo) {
    if (vertical.value) t.scrollTop = v
    else t.scrollLeft = rtl.value ? -v : v
  }
}
/** Scrolls item `i` into the focal (large) position. */
function scrollToIndex(i: number, smooth = true) {
  const n = props.items.length
  if (vertical.value) return scrollToOffset(Math.max(0, Math.min(n - 1, i)) * pageSize(), smooth)
  scrollToOffset(carouselScrollFor(arrangement.value, n, i), smooth)
}
function step(dir: 1 | -1) {
  const s = scrollPos()
  const p = pageSize()
  // From the slot nearest the current offset, so the end (not a multiple of the pitch) still steps back.
  const target = (Math.round(s / p) + dir) * p
  scrollToOffset(dir > 0 ? Math.max(target, s + 1) : Math.min(target, s - 1))
}
const next = () => step(1)
const prev = () => step(-1)

function onKeydown(e: KeyboardEvent) {
  const target = e.target as HTMLElement
  // Leave keys to form controls / custom widgets inside items.
  if (target !== track.value && !target.classList.contains('wk-carousel__action')) return
  const fwd = vertical.value ? 'ArrowDown' : rtl.value ? 'ArrowLeft' : 'ArrowRight'
  const back = vertical.value ? 'ArrowUp' : rtl.value ? 'ArrowRight' : 'ArrowLeft'
  if (e.key === fwd) next()
  else if (e.key === back) prev()
  else if (e.key === 'Home') scrollToOffset(0)
  else if (e.key === 'End') scrollToOffset(maxScroll())
  else return
  e.preventDefault()
}

/** Focus moved into a masked or clipped item: bring it to the focal position. */
function onFocusIn(e: FocusEvent) {
  if (vertical.value) return
  const slot = (e.target as HTMLElement).closest<HTMLElement>('.wk-carousel__item')
  if (!slot || !track.value?.contains(slot)) return
  const i = Number(slot.dataset.index)
  const size = parseFloat(slot.style.getPropertyValue('--_s')) || arrangement.value.large
  const a = arrangement.value
  const start = a.pad + i * a.step - scrollPos() + (parseFloat(slot.style.getPropertyValue('--_x')) || 0)
  const clipped = start < -0.5 || start + size > a.size + 0.5
  if (size < a.large - 1 || (a.size > 0 && clipped)) scrollToIndex(i)
}

function onActivate(i: number, e?: MouseEvent) {
  const item = props.items[i]
  if (!item || item.disabled) {
    e?.preventDefault()
    return
  }
  // A small/medium item is first brought into focus (M3); links still follow.
  const slot = slots()[i]
  const size = parseFloat(slot?.style.getPropertyValue('--_s') ?? '') || arrangement.value.large
  if (!vertical.value && size < arrangement.value.large - 1) scrollToIndex(i)
  emit('select', item, i)
}

/* ── mouse drag-to-scroll (touch and pen already scroll natively) ── */
const dragging = ref(false)
const drag = createDragSession({ axis: 'x' })
let dragOrigin = 0
function onPointerDown(e: PointerEvent) {
  if (e.pointerType !== 'mouse' || e.button !== 0 || vertical.value) return
  if ((e.target as Element).closest('input, textarea, select, [contenteditable], [data-wk-no-swipe]')) return
  drag.start(e)
  dragOrigin = scrollPos()
}
function onPointerMove(e: PointerEvent) {
  const m = drag.move(e)
  if (m?.phase !== 'dragging' || !track.value) return
  if (m.started) {
    track.value.setPointerCapture?.(e.pointerId)
    dragging.value = true
  }
  const logical = dragOrigin - m.delta * (rtl.value ? -1 : 1)
  const v = Math.max(0, Math.min(maxScroll(), logical))
  track.value.scrollLeft = rtl.value ? -v : v
}
function endDrag(e: PointerEvent, cancelled: boolean) {
  let release: ReturnType<typeof drag.end> = null
  if (cancelled) drag.cancel(e)
  else release = drag.end(e)
  if (!dragging.value) return
  dragging.value = false
  if (cancelled || !release) return
  suppressNextClick(track.value)
  if (!snapping.value) return
  // Settle on an item, biased by the fling direction.
  const v = release.velocity * (rtl.value ? -1 : 1)
  const p = pageSize()
  const s = scrollPos()
  const base = s / p
  const i = Math.abs(v) > 0.3 ? (v < 0 ? Math.ceil(base) : Math.floor(base)) : Math.round(base)
  scrollToOffset(i * p)
}

defineExpose({ scrollToIndex, next, prev, index })
</script>

<template>
  <section
    ref="root"
    :class="[
      'wk-carousel',
      `wk-carousel--${layout}`,
      {
        'wk-carousel--center': layout === 'hero' && align === 'center',
        'wk-carousel--snap': snapping,
        'wk-carousel--rtl': rtl,
        'wk-carousel--dragging': dragging,
        'wk-carousel--measured': viewport > 0,
      },
    ]"
    :style="rootStyle"
    role="region"
    aria-roledescription="carousel"
    :aria-label="label"
  >
    <div
      ref="track"
      class="wk-carousel__track"
      tabindex="0"
      @scroll.passive="schedule"
      @keydown="onKeydown"
      @focusin="onFocusIn"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="endDrag($event, false)"
      @pointercancel="endDrag($event, true)"
      @lostpointercapture.self="endDrag($event, true)"
    >
      <div
        v-for="(item, i) in items"
        :key="item.key ?? i"
        class="wk-carousel__item"
        role="group"
        aria-roledescription="slide"
        :aria-label="item.label ?? `${i + 1} of ${items.length}`"
        :data-index="i"
      >
        <div class="wk-carousel__mask">
          <div class="wk-carousel__content">
            <slot name="item" :item="item" :index="i">
              <img v-if="item.src" class="wk-carousel__img" :src="item.src" :alt="item.alt ?? ''" loading="lazy" draggable="false" />
              <div v-if="item.label || item.supportingText" class="wk-carousel__text" aria-hidden="true">
                <span v-if="item.label" class="wk-carousel__label">{{ item.label }}</span>
                <span v-if="item.supportingText" class="wk-carousel__supporting">{{ item.supportingText }}</span>
              </div>
            </slot>
          </div>
          <a
            v-if="item.href"
            class="wk-carousel__action"
            :href="item.disabled ? undefined : item.href"
            :aria-label="item.label || item.alt || `${i + 1} of ${items.length}`"
            :aria-disabled="item.disabled ? 'true' : undefined"
            draggable="false"
            @click="onActivate(i, $event)"
          />
          <button
            v-else-if="clickable"
            type="button"
            class="wk-carousel__action"
            :aria-label="item.label || item.alt || `${i + 1} of ${items.length}`"
            :disabled="item.disabled"
            @click="onActivate(i)"
          />
        </div>
      </div>
    </div>
    <div v-if="controls" class="wk-carousel__controls">
      <WButton variant="tonal" icon :aria-label="prevLabel" :disabled="atStart" @click="prev">
        <svg class="wk-carousel__chevron" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><path d="M15.4 18 9.4 12l6-6 1.4 1.4-4.6 4.6 4.6 4.6Z" /></svg>
      </WButton>
      <WButton variant="tonal" icon :aria-label="nextLabel" :disabled="atEnd" @click="next">
        <svg class="wk-carousel__chevron" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><path d="m8.6 18-1.4-1.4 4.6-4.6-4.6-4.6L8.6 6l6 6Z" /></svg>
      </WButton>
    </div>
  </section>
</template>
