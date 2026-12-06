<script setup lang="ts">
/**
 * WAvatar — image → initials → icon fallback chain.
 *
 *  - The image fades in only once it has decoded, so slow networks never show a half-painted
 *    photo; a broken URL silently falls back to initials.
 *  - Initials get a stable colour derived from the name (FNV-1a hash → hue) in OKLCH at a
 *    fixed lightness/chroma, so every generated colour has the same contrast with its text
 *    in both light and dark themes.
 *  - `status` adds a presence dot that respects the avatar shape.
 */
import { getInitials, hashString } from '@wavekit/core'
import { computed, ref, watch } from 'vue'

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
  }>(),
  { size: 'md', shape: 'circle', src: undefined, name: undefined, alt: undefined, status: undefined },
)
defineSlots<{ default?: () => unknown }>()

const sizes = { xs: 24, sm: 32, md: 40, lg: 56, xl: 96 } as const
const px = computed(() => (typeof props.size === 'number' ? props.size : sizes[props.size]))
const state = ref<'loading' | 'loaded' | 'error'>('loading')
watch(
  () => props.src,
  () => (state.value = 'loading'),
)
const initials = computed(() => (props.name ? getInitials(props.name) : ''))
const hue = computed(() => (props.name ? hashString(props.name) % 360 : 0))
const label = computed(() => props.alt ?? props.name)
const showImage = computed(() => Boolean(props.src) && state.value !== 'error')
</script>

<template>
  <span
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
      class="wk-avatar__img"
      :src="src"
      alt=""
      decoding="async"
      loading="lazy"
      draggable="false"
      @load="state = 'loaded'"
      @error="state = 'error'"
    />
    <span v-if="status" :class="['wk-avatar__status', `wk-avatar__status--${status}`]" aria-hidden="true" />
  </span>
</template>

<style>
@layer wavekit.components {
  .wk-avatar {
    position: relative;
    display: inline-grid;
    flex: none;
    inline-size: var(--_size);
    block-size: var(--_size);
    border-radius: 50%;
    vertical-align: middle;
    font-family: var(--wk-font-sans);
    font-size: calc(var(--_size) * 0.4);
    font-weight: 500;
    user-select: none;
  }
  .wk-avatar--rounded { border-radius: calc(var(--_size) * 0.28); }
  .wk-avatar--square { border-radius: var(--wk-radius-xs); }
  .wk-avatar__fallback, .wk-avatar__img {
    grid-area: 1 / 1;
    inline-size: 100%;
    block-size: 100%;
    border-radius: inherit;
  }
  .wk-avatar__fallback {
    display: grid;
    place-items: center;
    background-color: oklch(0.88 0.07 var(--_hue));
    color: oklch(0.32 0.09 var(--_hue));
    overflow: hidden;
  }
  [data-wk-theme='dark'] .wk-avatar__fallback { background-color: oklch(0.38 0.08 var(--_hue)); color: oklch(0.92 0.05 var(--_hue)); }
  @media (prefers-color-scheme: dark) {
    :root:not([data-wk-theme='light']) .wk-avatar__fallback { background-color: oklch(0.38 0.08 var(--_hue)); color: oklch(0.92 0.05 var(--_hue)); }
  }
  .wk-avatar--neutral .wk-avatar__fallback { background-color: var(--wk-color-primary-container); color: var(--wk-color-on-primary-container); }
  .wk-avatar__fallback svg { inline-size: 60%; block-size: 60%; }
  .wk-avatar__img {
    object-fit: cover;
    opacity: 0;
    transition: opacity var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects);
  }
  .wk-avatar--loaded .wk-avatar__img { opacity: 1; }
  .wk-avatar__status {
    position: absolute;
    inset-block-end: 0;
    inset-inline-end: 0;
    inline-size: max(8px, calc(var(--_size) * 0.26));
    block-size: max(8px, calc(var(--_size) * 0.26));
    box-sizing: border-box;
    border: 2px solid var(--wk-color-surface);
    border-radius: 50%;
  }
  .wk-avatar--circle .wk-avatar__status { inset-block-end: 2%; inset-inline-end: 2%; }
  .wk-avatar__status--online { background-color: oklch(0.68 0.17 150); }
  .wk-avatar__status--busy { background-color: var(--wk-color-error); }
  .wk-avatar__status--away { background-color: oklch(0.8 0.15 80); }
  .wk-avatar__status--offline { background-color: var(--wk-color-outline); }
}
</style>
