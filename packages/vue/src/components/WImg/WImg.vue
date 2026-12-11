<script setup lang="ts">
/**
 * WImg — a responsive image that loads gracefully.
 *
 *  - **No layout shift:** give `aspectRatio` (`16/9`, `"4:3"`, `1.5`) or a numeric `width` and
 *    `height` and the box is reserved before a byte arrives. Without either, the image keeps its
 *    own proportions; a `lazySrc` lends its proportions until then.
 *  - **Loading:** the image fades in once decoded, over a `lazySrc` (a tiny blurred preview), the
 *    `placeholder` slot, or a tonal surface. An image that is already there when the component
 *    mounts (server render, cache) is shown at once, never faded twice.
 *  - **Errors:** a broken source shows the `error` slot (default: a broken-image glyph on a tonal
 *    surface). The `alt` text stays on the `<img>` for assistive technology.
 *  - **Responsive sources:** `srcset`/`sizes`, or `sources` for art direction and modern formats
 *    (rendered as `<picture>`).
 *  - `fit`/`position` map to `object-fit`/`object-position` whenever the box has a set shape.
 *    `gradient` lays a CSS gradient over the image (to keep overlaid text legible), and the default
 *    slot is laid over it all.
 *  - `alt` is required: describe the image, or pass `""` for a purely decorative one.
 *  - Spans its container's width unless `width` is set. Inside a shrink-to-fit ancestor
 *    (inline-block, a centred flex box) there is no width to span, so give it one.
 *  - Attributes go to the `<img>` (e.g. `crossorigin`, `fetchpriority`); `class`, `style` and
 *    listeners go to the outer box.
 */
import { parseAspectRatio } from '@wavekit/core'
import { computed, onMounted, ref, useAttrs, watch } from 'vue'
import { useImageStatus } from '../../utils/image.ts'
import type { ImageStatus } from '@wavekit/core'

/** One `<source>` of a `<picture>`: a format (`type`) or a viewport condition (`media`). */
export interface ImgSource {
  srcset: string
  type?: string
  media?: string
  sizes?: string
}

defineOptions({ name: 'WImg', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    src?: string
    /** Describes the image; `""` marks it decorative (hidden from assistive technology). */
    alt: string
    srcset?: string
    sizes?: string
    /** Extra `<source>` candidates, tried in order before `src`/`srcset`. */
    sources?: ImgSource[]
    /** A tiny, quick preview (e.g. a 16 px thumbnail or data URL), shown blurred until `src` is ready. */
    lazySrc?: string
    /** Width ÷ height: `16/9`, `"16:9"`, `"1.5"` or `1.5`. */
    aspectRatio?: number | string
    /** A number is in px; a string is any CSS length (`"50%"`, `"20rem"`). */
    width?: number | string
    height?: number | string
    fit?: 'cover' | 'contain' | 'fill' | 'none' | 'scale-down'
    /** `object-position`, e.g. `"top"` or `"30% 70%"`. */
    position?: string
    rounded?: 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'full'
    /** A CSS gradient laid over the image, e.g. `"to top, rgb(0 0 0 / 0.6), transparent 60%"` or a full `linear-gradient(…)`. */
    gradient?: string
    loading?: 'lazy' | 'eager'
    /** Fade the image in when it arrives. */
    transition?: boolean
  }>(),
  {
    src: undefined,
    srcset: undefined,
    sizes: undefined,
    sources: () => [],
    lazySrc: undefined,
    aspectRatio: undefined,
    width: undefined,
    height: undefined,
    fit: 'cover',
    position: undefined,
    rounded: 'none',
    gradient: undefined,
    loading: 'lazy',
    transition: true,
  },
)
const emit = defineEmits<{ load: [event: Event]; error: [event: Event] }>()
defineSlots<{
  default?: (props: { status: ImageStatus }) => unknown
  placeholder?: () => unknown
  error?: () => unknown
}>()

const img = ref<HTMLImageElement | null>(null)
const lazyImg = ref<HTMLImageElement | null>(null)
const sourceKey = () => [props.src ?? '', props.srcset ?? '', ...props.sources.map((s) => `${s.media ?? ''} ${s.type ?? ''} ${s.srcset}`)].join('\n').trim()
const { status, settledOnMount, onLoad, onError } = useImageStatus(img, sourceKey)

/** The lazy preview's own proportions, used while nothing else defines the box. */
const lazyRatio = ref<number | null>(null)
const measureLazy = () => {
  const el = lazyImg.value
  if (el && el.naturalWidth > 0 && el.naturalHeight > 0) lazyRatio.value = el.naturalWidth / el.naturalHeight
}

const css = (v: number | string | undefined) => (typeof v === 'number' ? `${v}px` : v)
const ratio = computed(() => {
  const explicit = parseAspectRatio(props.aspectRatio)
  if (explicit) return explicit
  if (typeof props.width === 'number' && typeof props.height === 'number' && props.width > 0 && props.height > 0) return props.width / props.height
  return status.value === 'loaded' ? null : lazyRatio.value
})
/** A set shape (ratio or height): the image fills the box with `object-fit`. Otherwise it is in flow. */
const fill = computed(() => ratio.value != null || props.height != null)
const gradientImage = computed(() => (!props.gradient ? undefined : /^[\w-]*gradient\(/.test(props.gradient.trim()) ? props.gradient : `linear-gradient(${props.gradient})`))

const attrs = useAttrs()
const rootAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([k]) => k === 'class' || k === 'style' || /^on[A-Z]/.test(k))))
const imgAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([k]) => !(k === 'class' || k === 'style' || /^on[A-Z]/.test(k)))))

/** Until mounted, the server-rendered image paints progressively (no hidden-until-JS image). */
const hydrated = ref(false)
onMounted(() => {
  hydrated.value = true
  measureLazy() // a cached or server-rendered preview may have loaded before Vue listened
})

/**
 * While the image fades in, what was under it (preview, placeholder, tonal surface) stays, so the
 * fade reveals the image over them rather than over the page. They go once the fade has ended.
 */
const revealing = ref(false)
const under = computed(() => status.value === 'loading' || status.value === 'idle' || revealing.value)
function handleLoad(e: Event) {
  const wasLoading = status.value === 'loading'
  onLoad()
  if (wasLoading && props.transition && hydrated.value) revealing.value = true
  emit('load', e)
}
function endReveal(e: TransitionEvent) {
  if (e.target === img.value && e.propertyName === 'opacity') revealing.value = false
}
watch(sourceKey, () => (revealing.value = false))
function handleError(e: Event) {
  onError()
  emit('error', e)
}
defineExpose({ status })
</script>

<template>
  <div
    v-bind="rootAttrs"
    :class="[
      'wk-img',
      `wk-img--${hydrated ? status : 'ssr'}`,
      `wk-img--fit-${fit}`,
      {
        'wk-img--fill': fill,
        [`wk-img--rounded-${rounded}`]: rounded !== 'none',
        'wk-img--revealing': revealing,
        'wk-img--instant': !transition || settledOnMount,
      },
    ]"
    :style="{ inlineSize: css(width), blockSize: css(height), aspectRatio: ratio ?? undefined, '--_position': position }"
  >
    <img v-if="lazySrc && under" ref="lazyImg" class="wk-img__lazy" :src="lazySrc" alt="" aria-hidden="true" decoding="async" draggable="false" @load="measureLazy" />
    <div v-if="$slots.placeholder && under" class="wk-img__placeholder"><slot name="placeholder" /></div>
    <picture v-if="sources.length" class="wk-img__picture">
      <source v-for="(s, i) in sources" :key="i" :srcset="s.srcset" :type="s.type" :media="s.media" :sizes="s.sizes" />
      <img ref="img" v-bind="imgAttrs" class="wk-img__img" :src="src" :srcset="srcset" :sizes="sizes" :alt="alt" :loading="loading" decoding="async" @load="handleLoad" @error="handleError" @transitionend="endReveal" @transitioncancel="endReveal" />
    </picture>
    <img v-else-if="src || srcset" ref="img" v-bind="imgAttrs" class="wk-img__img" :src="src" :srcset="srcset" :sizes="sizes" :alt="alt" :loading="loading" decoding="async" @load="handleLoad" @error="handleError" @transitionend="endReveal" @transitioncancel="endReveal" />
    <div v-if="gradientImage" class="wk-img__gradient" :style="{ backgroundImage: gradientImage }" aria-hidden="true" />
    <div v-if="status === 'error'" class="wk-img__error">
      <slot name="error">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21q-.82 0-1.41-.59Q3 19.82 3 19V5q0-.82.59-1.41Q4.18 3 5 3h14q.82 0 1.41.59Q21 4.18 21 5v14q0 .82-.59 1.41Q19.82 21 19 21Zm1-8.58 4-4 4 4 4-4 1 1V5H5v6.42Zm-1 6.58h14v-8.6l-1-1-4 4-4-4-4 4-1-1V19Zm0 0v-8.6 2V5v14Z" /></svg>
      </slot>
    </div>
    <div v-if="$slots.default" class="wk-img__content"><slot :status="status" /></div>
  </div>
</template>
