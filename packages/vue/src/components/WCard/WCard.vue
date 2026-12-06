<script setup lang="ts">
/**
 * WCard — a surface for related content.
 *
 * - Variants: elevated, filled, outlined, glass.
 * - `interactive`: hover lift (mouse only), press scale, ripple, keyboard focusable.
 *   Rendered as <a> with `href`, as <button>-like otherwise — the whole card is one target.
 * - `tilt`: spring-driven 3D perspective tilt with a moving glare highlight and parallax
 *   depth on the media layer. Mouse/pen only; disabled under reduced motion.
 * - `mediaRatio`: reserves the media box (no layout shift).
 */
import { computed, ref } from 'vue'
import { useRipple } from '../../composables/useRipple.ts'
import { useTilt } from '../../composables/useTilt.ts'
import WAspectRatio from '../WAspectRatio/WAspectRatio.vue'

defineOptions({ name: 'WCard' })

const props = withDefaults(
  defineProps<{
    variant?: 'elevated' | 'filled' | 'outlined' | 'glass'
    interactive?: boolean
    tilt?: boolean
    tiltMax?: number
    glare?: boolean
    href?: string
    as?: string
    padding?: 'none' | 'sm' | 'md' | 'lg'
    mediaRatio?: string | number
  }>(),
  { variant: 'elevated', tiltMax: 8, glare: true, padding: 'md', href: undefined, as: undefined, mediaRatio: '16 / 9' },
)
const emit = defineEmits<{ click: [e: MouseEvent] }>()
defineSlots<{ media?: () => unknown; header?: () => unknown; default?: () => unknown; actions?: () => unknown }>()

const el = ref<HTMLElement | null>(null)
const pressed = ref(false)
const tag = computed(() => props.as ?? (props.href ? 'a' : props.interactive ? 'div' : 'div'))
const clickable = computed(() => props.interactive || Boolean(props.href))

useRipple(el, { disabled: () => !clickable.value })
useTilt(el, () => props.tilt, { max: props.tiltMax })

function onClick(e: MouseEvent) {
  if (clickable.value) emit('click', e)
}
function onKey(e: KeyboardEvent) {
  if (!clickable.value || props.href) return
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).click()
  }
}
</script>

<template>
  <component
    :is="tag"
    ref="el"
    :href="href"
    :role="clickable && !href ? 'button' : undefined"
    :tabindex="clickable && !href ? 0 : undefined"
    :class="[
      'wk-card',
      `wk-card--${variant}`,
      `wk-card--pad-${padding}`,
      { 'wk-card--interactive': clickable, 'wk-card--tilt': tilt },
    ]"
    :data-pressed="pressed ? '' : undefined"
    @click="onClick"
    @keydown="onKey"
    @pointerdown="pressed = clickable"
    @pointerup="pressed = false"
    @pointerleave="pressed = false"
    @pointercancel="pressed = false"
  >
    <div v-if="$slots.media" class="wk-card__media">
      <WAspectRatio :ratio="mediaRatio"><slot name="media" /></WAspectRatio>
    </div>
    <div v-if="$slots.header" class="wk-card__header"><slot name="header" /></div>
    <div v-if="$slots.default" class="wk-card__body"><slot /></div>
    <div v-if="$slots.actions" class="wk-card__actions" @click.stop @pointerdown.stop><slot name="actions" /></div>
    <span v-if="tilt && glare" class="wk-card__glare" aria-hidden="true" />
  </component>
</template>

<style>
@layer wavekit.components {
  .wk-card {
    --_pad: 16px;
    --_bg: var(--wk-color-surface-container-low);
    --_shadow: var(--wk-elevation-1);
    --_shadow-hover: var(--wk-elevation-2);
    position: relative;
    display: flex;
    flex-direction: column;
    border-radius: var(--wk-radius-lg);
    background-color: var(--_bg);
    color: var(--wk-color-on-surface);
    box-shadow: var(--_shadow);
    overflow: hidden;
    text-decoration: none;
    font-family: var(--wk-font-sans);
    isolation: isolate;
    outline: none;
    transform-style: preserve-3d;
    transition:
      transform var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial),
      box-shadow var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects),
      background-color var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects);
  }
  .wk-card--pad-none { --_pad: 0px; }
  .wk-card--pad-sm { --_pad: 12px; }
  .wk-card--pad-lg { --_pad: 24px; }
  .wk-card--filled { --_bg: var(--wk-color-surface-container-highest); --_shadow: none; --_shadow-hover: var(--wk-elevation-1); }
  .wk-card--outlined { --_bg: var(--wk-color-surface); --_shadow: none; --_shadow-hover: var(--wk-elevation-1); border: 1px solid var(--wk-color-outline-variant); }
  .wk-card--glass {
    --_bg: color-mix(in oklab, var(--wk-color-surface) 45%, transparent);
    --_shadow: inset 0 1px 0 rgb(255 255 255 / 0.4), 0 8px 32px -8px rgb(0 0 0 / 0.25);
    --_shadow-hover: inset 0 1px 0 rgb(255 255 255 / 0.5), 0 16px 40px -10px rgb(0 0 0 / 0.3);
    border: 1px solid color-mix(in oklab, white 35%, transparent);
    backdrop-filter: blur(var(--wk-blur-md)) saturate(180%);
    -webkit-backdrop-filter: blur(var(--wk-blur-md)) saturate(180%);
  }

  .wk-card__media { position: relative; transform: translateZ(0); }
  .wk-card--tilt .wk-card__media { transform: translateZ(24px) scale(0.98); transition: transform var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial); }
  .wk-card__header { padding: var(--_pad) var(--_pad) 0; }
  .wk-card__body { padding: var(--_pad); flex: 1; }
  .wk-card__header + .wk-card__body { padding-block-start: 8px; }
  .wk-card__actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; padding: 0 var(--_pad) var(--_pad); position: relative; z-index: 2; }

  .wk-card--interactive { cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .wk-card--interactive::before {
    content: '';
    position: absolute;
    inset: 0;
    background-color: var(--wk-color-on-surface);
    opacity: 0;
    pointer-events: none;
    z-index: 1;
    transition: opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  @media (hover: hover) {
    .wk-card--interactive:not(.wk-card--tilt):hover { transform: translateY(-2px); }
    .wk-card--interactive:hover { box-shadow: var(--_shadow-hover); }
    .wk-card--interactive:hover::before { opacity: var(--wk-state-hover); }
  }
  .wk-card--interactive:not(.wk-card--tilt)[data-pressed] { transform: scale(0.985); }
  .wk-card--interactive[data-pressed]::before { opacity: var(--wk-state-pressed); }
  .wk-card--interactive:focus-visible { outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color); outline-offset: var(--wk-focus-ring-offset); }

  /* Tilt is driven by JS springs → disable the CSS transform transition to avoid double easing */
  .wk-card--tilt { transition-property: box-shadow, background-color; will-change: transform; }
  .wk-card__glare {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 3;
    border-radius: inherit;
    background: radial-gradient(circle at var(--wk-glare-x, 50%) var(--wk-glare-y, 50%), rgb(255 255 255 / 0.35), transparent 55%);
    mix-blend-mode: soft-light;
    opacity: var(--wk-tilt-active, 0);
    transition: opacity var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects);
  }
  @media (prefers-reduced-motion: reduce) {
    .wk-card--interactive:hover, .wk-card--interactive[data-pressed] { transform: none !important; }
  }
}
</style>
