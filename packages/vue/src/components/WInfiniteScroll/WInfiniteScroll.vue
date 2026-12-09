<script setup lang="ts">
/**
 * WInfiniteScroll — load more content as the user reaches the end (or the start, for chat history).
 *
 *   <WInfiniteScroll @load="({ done }) => fetchMore().then((more) => done(more.length ? 'ok' : 'empty'))">
 *     <Item v-for="i in items" … />
 *   </WInfiniteScroll>
 *
 *  - `load` gives `{ side, done }`. Call `done('ok' | 'empty' | 'error')` when the request settles.
 *    `empty` stops loading on that side; `error` shows a Retry button.
 *  - After `ok`, it loads again while the end is still in view, so a short first page fills the
 *    screen.
 *  - `mode="manual"` shows a "Load more" button instead of loading on scroll. That is better for
 *    pages with a footer, and a keyboard-friendly fallback.
 *  - Scrolls with the page by default. With `height`, the component is its own scroll container.
 *  - `side="start"` or `"both"`: content prepended at the start keeps the scroll position, so the
 *    view doesn't jump when older messages arrive.
 *  - Accessible: `aria-busy` while loading, and a polite status announces "Loading…", the end of the
 *    list and errors (the texts are props, for localisation).
 *  - Slots: `loading`, `empty`, `error({ retry })`, `load-more({ load, side })`.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'

defineOptions({ name: 'WInfiniteScroll' })

type Side = 'start' | 'end'
type Status = 'idle' | 'loading' | 'empty' | 'error'
const props = withDefaults(
  defineProps<{
    side?: Side | 'both'
    mode?: 'intersect' | 'manual'
    /** Distance from the edge at which loading starts (IntersectionObserver rootMargin), px. */
    margin?: number
    /** Make the component its own scroll container with this height (CSS length or px number). */
    height?: string | number
    disabled?: boolean
    /** Root element. */
    tag?: string
    loadingText?: string
    emptyText?: string
    errorText?: string
    retryText?: string
    loadMoreText?: string
  }>(),
  {
    side: 'end',
    mode: 'intersect',
    margin: 200,
    height: undefined,
    tag: 'div',
    loadingText: 'Loading…',
    emptyText: 'No more items',
    errorText: 'Couldn’t load more items.',
    retryText: 'Retry',
    loadMoreText: 'Load more',
  },
)
const emit = defineEmits<{ load: [p: { side: Side; done: (status: 'ok' | 'empty' | 'error') => void }] }>()
defineSlots<{
  default?: () => unknown
  loading?: (p: { side: Side }) => unknown
  empty?: (p: { side: Side }) => unknown
  error?: (p: { side: Side; retry: () => void }) => unknown
  'load-more'?: (p: { side: Side; load: () => void }) => unknown
}>()

const root = ref<HTMLElement | null>(null)
const startSentinel = ref<HTMLElement | null>(null)
const endSentinel = ref<HTMLElement | null>(null)
const status = reactive<Record<Side, Status>>({ start: 'idle', end: 'idle' })
const sides = computed<Side[]>(() => (props.side === 'both' ? ['start', 'end'] : [props.side]))
const busy = computed(() => status.start === 'loading' || status.end === 'loading')
const scroller = computed(() => props.height !== undefined)
const announcement = computed(() => {
  const s = sides.value.map((x) => status[x])
  if (s.includes('loading')) return props.loadingText
  if (s.includes('error')) return props.errorText
  if (s.includes('empty')) return props.emptyText
  return ''
})
let observer: IntersectionObserver | null = null
const visible: Record<Side, boolean> = { start: false, end: false }

let alive = true
function load(side: Side) {
  // a page arriving (or the follow-up frame) after unmount must not start another load
  if (!alive || props.disabled || status[side] === 'loading' || status[side] === 'empty') return
  status[side] = 'loading'
  // Prepending: remember the distance from the bottom, restore it after the new content renders.
  const el = root.value
  const fromBottom = side === 'start' && el && scroller.value ? el.scrollHeight - el.scrollTop : null
  let settled = false
  emit('load', {
    side,
    done: (result) => {
      if (settled) return
      settled = true
      status[side] = result === 'ok' ? 'idle' : result
      void nextTick(() => {
        if (fromBottom !== null && el) el.scrollTop = el.scrollHeight - fromBottom
        // Still in view after a page arrived (short pages, tall screens): keep loading.
        if (result === 'ok' && props.mode === 'intersect') requestAnimationFrame(() => visible[side] && load(side))
      })
    },
  })
}
function observe() {
  observer?.disconnect()
  observer = null
  if (props.mode !== 'intersect' || props.disabled || typeof IntersectionObserver === 'undefined') return
  observer = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const side: Side = e.target === startSentinel.value ? 'start' : 'end'
        visible[side] = e.isIntersecting
        if (e.isIntersecting) load(side)
      }
    },
    { root: scroller.value ? root.value : null, rootMargin: `${props.margin}px` },
  )
  for (const s of sides.value) {
    const el = s === 'start' ? startSentinel.value : endSentinel.value
    if (el) observer.observe(el)
  }
}
onMounted(() => {
  // Chat-style lists start scrolled to the newest content at the end.
  if (props.side === 'start' && scroller.value && root.value) root.value.scrollTop = root.value.scrollHeight
  observe()
})
watch(() => [props.mode, props.disabled, props.side, props.margin, props.height], () => void nextTick(observe))
onBeforeUnmount(() => {
  alive = false
  observer?.disconnect()
})

/** Reset a side after `empty`/`error` (e.g. a new search): loading resumes. */
function reset(side?: Side) {
  for (const s of side ? [side] : (['start', 'end'] as Side[])) status[s] = 'idle'
  void nextTick(observe)
}
defineExpose({ reset, load, status })
const style = computed(() => (props.height === undefined ? undefined : { blockSize: typeof props.height === 'number' ? `${props.height}px` : props.height }))
</script>

<template>
  <component :is="tag" ref="root" :class="['wk-infinite-scroll', { 'wk-infinite-scroll--scroller': scroller }]" :style="style" :aria-busy="busy ? 'true' : undefined">
    <template v-for="pos in ['start', 'end'] as const" :key="pos">
      <div v-if="pos === 'end'" class="wk-infinite-scroll__content"><slot /></div>
      <div
        v-if="sides.includes(pos)"
        :ref="(el) => (pos === 'start' ? (startSentinel = el as HTMLElement | null) : (endSentinel = el as HTMLElement | null))"
        :class="['wk-infinite-scroll__side', `wk-infinite-scroll__side--${pos}`]"
      >
        <slot v-if="status[pos] === 'loading'" name="loading" :side="pos">
          <span class="wk-infinite-scroll__spinner" aria-hidden="true" />
        </slot>
        <slot v-else-if="status[pos] === 'empty'" name="empty" :side="pos">
          <span class="wk-infinite-scroll__message">{{ emptyText }}</span>
        </slot>
        <slot v-else-if="status[pos] === 'error'" name="error" :side="pos" :retry="() => load(pos)">
          <span class="wk-infinite-scroll__message">{{ errorText }}</span>
          <button type="button" class="wk-infinite-scroll__button" @click="load(pos)">{{ retryText }}</button>
        </slot>
        <slot v-else-if="mode === 'manual' && !disabled" name="load-more" :side="pos" :load="() => load(pos)">
          <button type="button" class="wk-infinite-scroll__button" @click="load(pos)">{{ loadMoreText }}</button>
        </slot>
      </div>
    </template>
    <span class="wk-visually-hidden" role="status">{{ announcement }}</span>
  </component>
</template>
