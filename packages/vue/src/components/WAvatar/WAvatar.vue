<script setup lang="ts">
/**
 * WAvatar — image → initials → icon fallback chain.
 *
 *  - The image fades in only once it has decoded, so slow networks never show a half-painted
 *    photo; a broken URL silently falls back to initials. An image that loaded before hydration
 *    (server render, cache) is picked up on mount.
 *  - Initials get a stable colour derived from the name (FNV-1a hash → hue) in OKLCH at a
 *    fixed lightness/chroma, so every generated colour has the same contrast with its text
 *    in both light and dark themes.
 *  - `status` adds a presence dot that respects the avatar shape.
 *  - `to` / `href` make it a linked avatar (a profile link): the shared routing contract —
 *    the router's link when the app has one, else `<a>`; no visual change, keyboard focusable.
 */
import { getInitials, hashString } from '@wavekit/core'
import { computed, ref } from 'vue'
import { useImageStatus } from '../../utils/image.ts'
import { resolveRouterLink, type RouteTarget } from '../../utils/router-link.ts'

defineOptions({ name: 'WAvatar' })

const props = withDefaults(
  defineProps<{
    src?: string
    name?: string
    alt?: string
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number
    shape?: 'circle' | 'rounded' | 'square'
    status?: 'online' | 'busy' | 'away' | 'offline'
    /** Use the theme's primary container instead of a name-derived colour. */
    neutral?: boolean
    /** Renders an `<a>` when set (a linked avatar). */
    href?: string
    /** Router location: rendered with NuxtLink / RouterLink when the app has one, else `<a href>` for a string. */
    to?: RouteTarget
  }>(),
  { size: 'md', shape: 'circle', src: undefined, name: undefined, alt: undefined, status: undefined, href: undefined, to: undefined },
)
defineSlots<{ default?: () => unknown }>()

const sizes = { xs: 24, sm: 32, md: 40, lg: 56, xl: 96 } as const
const px = computed(() => (typeof props.size === 'number' ? props.size : sizes[props.size]))
const img = ref<HTMLImageElement | null>(null)
// Also settles an image that finished before hydration (it would otherwise stay invisible).
const { status: state, onLoad, onError } = useImageStatus(img, () => props.src)
const initials = computed(() => (props.name ? getInitials(props.name) : ''))
const hue = computed(() => (props.name ? hashString(props.name) % 360 : 0))
const label = computed(() => props.alt ?? props.name)
const showImage = computed(() => Boolean(props.src) && state.value !== 'error')
/** The shared routing contract (WButton/WChip): the router's link while it can navigate, an `<a>`
   for `href` or a string `to`, otherwise a plain span. */
const routerLink = resolveRouterLink()
const tag = computed(() => {
  if (props.to !== undefined && routerLink) return routerLink
  return props.href || typeof props.to === 'string' ? 'a' : 'span'
})
const linkAttrs = computed(() => {
  if (typeof tag.value !== 'string') return { to: props.to }
  if (tag.value !== 'a') return {}
  const href = props.href ?? (typeof props.to === 'string' ? props.to : undefined)
  return href ? { href } : {}
})
</script>

<template>
  <component
    :is="tag"
    v-bind="linkAttrs"
    :class="[
      'wk-avatar',
      `wk-avatar--${shape}`,
      { 'wk-avatar--neutral': neutral || !name, 'wk-avatar--loaded': state === 'loaded' },
    ]"
    :style="{ '--_size': `${px}px`, '--_hue': String(hue) }"
    :role="label ? 'img' : undefined"
    :aria-label="label ? `${label}${status ? `, ${status}` : ''}` : undefined"
    :aria-hidden="label ? undefined : 'true'"
  >
    <span v-if="!showImage || state !== 'loaded'" class="wk-avatar__fallback" aria-hidden="true">
      <slot>
        <template v-if="initials">{{ initials }}</template>
        <svg v-else viewBox="0 0 24 24"><path d="M12 12q-1.65 0-2.83-1.18Q8 9.65 8 8t1.17-2.83Q10.35 4 12 4t2.83 1.17Q16 6.35 16 8t-1.17 2.82Q13.65 12 12 12Zm-8 8v-2.8q0-.85.44-1.56.44-.72 1.16-1.09 1.55-.78 3.15-1.16Q10.35 13 12 13t3.25.39q1.6.38 3.15 1.16.73.37 1.16 1.09.44.71.44 1.56V20Z" fill="currentColor" /></svg>
      </slot>
    </span>
    <img
      v-if="showImage"
      ref="img"
      class="wk-avatar__img"
      :src="src"
      alt=""
      decoding="async"
      loading="lazy"
      draggable="false"
      @load="onLoad"
      @error="onError"
    />
    <span v-if="status" :class="['wk-avatar__status', `wk-avatar__status--${status}`]" aria-hidden="true" />
  </component>
</template>
