<script setup lang="ts">
/**
 * WProgress — linear or circular, determinate or indeterminate, flat or M3 Expressive
 * "wavy".
 *
 *  - Determinate value changes animate with the default spatial spring, so jumps from
 *    network chunks look continuous.
 *  - Wavy linear: the active indicator is a block masked by a tiled sine wave (core
 *    `wavyLineTile`); the wave *travels* by animating `mask-position` — compositor-only.
 *  - Wavy circular: a ring whose radius oscillates (core `wavyCirclePath`), filled with
 *    `stroke-dashoffset` on a normalised `pathLength`.
 *  - A gap separates indicator and track, and a stop dot marks the end of a determinate
 *    linear track (M3 2024 accessibility update: the end must be visible without colour).
 *  - Reduced motion: the wave stops travelling and indeterminate becomes a slow pulse
 *    instead of sweeping bars — still clearly "busy", nothing flies around.
 */
import { svgToDataUrl, wavyCirclePath, wavyLineTile } from '@wavekit/core'
import { computed } from 'vue'

defineOptions({ name: 'WProgress' })

const props = withDefaults(
  defineProps<{
    /** 0…max. Omit (or `indeterminate`) for indeterminate. */
    value?: number
    max?: number
    indeterminate?: boolean
    type?: 'linear' | 'circular'
    wavy?: boolean
    /** Circular diameter in px. */
    size?: number
    /** Stroke thickness in px. */
    thickness?: number
    label?: string
    /** Hide the end-of-track stop dot. */
    hideStop?: boolean
  }>(),
  { max: 100, type: 'linear', size: 48, thickness: 4, label: undefined, value: undefined },
)

const isIndeterminate = computed(() => props.indeterminate || props.value === undefined)
const ratio = computed(() => (isIndeterminate.value ? 0 : Math.min(1, Math.max(0, (props.value ?? 0) / props.max))))

// Linear wave tile — amplitude scales with thickness so it reads well at every size.
const amp = computed(() => Math.max(1.5, props.thickness * 0.75))
const tile = computed(() => wavyLineTile(Math.max(24, props.thickness * 10), amp.value, props.thickness))
const linearStyle = computed(() => ({
  '--_t': `${props.thickness}px`,
  '--_h': `${props.wavy ? tile.value.height : props.thickness}px`,
  '--_v': String(ratio.value),
  '--_wave': props.wavy ? svgToDataUrl(tile.value.svg) : undefined,
  '--_wl': `${Math.max(24, props.thickness * 10)}px`,
}))

// Circular geometry (in a size×size viewBox).
const c = computed(() => props.size / 2)
const r = computed(() => c.value - props.thickness / 2 - (props.wavy ? amp.value * 0.6 : 0))
const ringPath = computed(() =>
  props.wavy
    ? wavyCirclePath(c.value, c.value, r.value, amp.value * 0.6, Math.max(6, Math.round((2 * Math.PI * r.value) / 14)))
    : `M${c.value} ${c.value - r.value}a${r.value} ${r.value} 0 1 1 0 ${2 * r.value}a${r.value} ${r.value} 0 1 1 0 ${-2 * r.value}`,
)
const trackPath = computed(
  () => `M${c.value} ${c.value - r.value}a${r.value} ${r.value} 0 1 1 0 ${2 * r.value}a${r.value} ${r.value} 0 1 1 0 ${-2 * r.value}`,
)
// Gap between indicator and track, as a fraction of the circumference (both ends).
const gap = computed(() => (props.thickness * 1.5) / (2 * Math.PI * r.value))

const aria = computed(() => ({
  role: 'progressbar',
  'aria-label': props.label,
  'aria-valuemin': isIndeterminate.value ? undefined : 0,
  'aria-valuemax': isIndeterminate.value ? undefined : props.max,
  'aria-valuenow': isIndeterminate.value ? undefined : props.value,
  'aria-busy': isIndeterminate.value ? ('true' as const) : undefined,
}))
</script>

<template>
  <div
    v-if="type === 'linear'"
    v-bind="aria"
    :class="['wk-progress', 'wk-progress--linear', { 'wk-progress--indeterminate': isIndeterminate, 'wk-progress--wavy': wavy }]"
    :style="linearStyle"
  >
    <template v-if="!isIndeterminate">
      <span class="wk-progress__indicator" />
      <span class="wk-progress__track" />
      <span v-if="!hideStop" class="wk-progress__stop" />
    </template>
    <template v-else>
      <span class="wk-progress__track wk-progress__track--full" />
      <span class="wk-progress__bar wk-progress__bar--1" />
      <span class="wk-progress__bar wk-progress__bar--2" />
    </template>
  </div>
  <div
    v-else
    v-bind="aria"
    :class="['wk-progress', 'wk-progress--circular', { 'wk-progress--indeterminate': isIndeterminate, 'wk-progress--wavy': wavy }]"
    :style="{ '--_size': `${size}px`, '--_v': String(ratio), '--_gap': String(gap) }"
  >
    <svg :viewBox="`0 0 ${size} ${size}`" focusable="false" aria-hidden="true">
      <path
        v-if="!isIndeterminate"
        class="wk-progress__ring-track"
        :d="trackPath"
        pathLength="1"
        fill="none"
        :stroke-width="thickness"
      />
      <path class="wk-progress__ring" :d="ringPath" pathLength="1" fill="none" :stroke-width="thickness" />
    </svg>
  </div>
</template>

<style>
@layer wavekit.components {
  .wk-progress { color: var(--wk-color-primary); }

  /* ── linear ── */
  .wk-progress--linear {
    position: relative;
    display: block;
    inline-size: 100%;
    block-size: var(--_h);
    overflow: hidden;
  }
  .wk-progress__indicator,
  .wk-progress__track,
  .wk-progress__bar,
  .wk-progress__stop {
    position: absolute;
    inset-block: 0;
    margin-block: auto;
  }
  .wk-progress__indicator {
    inset-inline-start: 0;
    inline-size: calc(var(--_v) * 100%);
    block-size: var(--_t);
    border-radius: var(--wk-radius-full);
    background-color: currentColor;
    transition: inline-size var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial);
  }
  .wk-progress__track {
    inset-inline-end: 0;
    inline-size: calc((1 - var(--_v)) * 100% - var(--_t));
    block-size: var(--_t);
    border-radius: var(--wk-radius-full);
    background-color: var(--wk-color-secondary-container);
    transition: inline-size var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial);
  }
  .wk-progress__track--full { inline-size: 100%; }
  .wk-progress__stop {
    inset-inline-end: 0;
    inline-size: var(--_t);
    block-size: var(--_t);
    border-radius: 50%;
    background-color: currentColor;
  }
  .wk-progress__bar {
    inline-size: 100%;
    block-size: var(--_t);
    border-radius: var(--wk-radius-full);
    background-color: currentColor;
    transform-origin: 0 50%;
    outline: 2px solid var(--wk-color-surface, transparent);
  }
  .wk-progress__bar--1 { animation: wk-progress-bar1 2s infinite linear; }
  .wk-progress__bar--2 { animation: wk-progress-bar2 2s infinite linear; }
  .wk-progress--linear.wk-progress--indeterminate:dir(rtl) { scale: -1 1; }
  @keyframes wk-progress-bar1 {
    0% { translate: -100% 0; transform: scaleX(0.1); animation-timing-function: cubic-bezier(0.5, 0, 0.7, 0.5); }
    40% { translate: 10% 0; transform: scaleX(0.6); animation-timing-function: cubic-bezier(0.3, 0.4, 0.55, 1); }
    75%, 100% { translate: 110% 0; transform: scaleX(0.1); }
  }
  @keyframes wk-progress-bar2 {
    0%, 30% { translate: -100% 0; transform: scaleX(0.1); animation-timing-function: cubic-bezier(0.2, 0, 0.5, 0.6); }
    65% { translate: 30% 0; transform: scaleX(0.5); animation-timing-function: cubic-bezier(0.15, 0.2, 0.6, 1); }
    100% { translate: 110% 0; transform: scaleX(0.1); }
  }

  /* wavy: indicator masked by a travelling sine tile */
  .wk-progress--wavy .wk-progress__indicator,
  .wk-progress--wavy .wk-progress__bar {
    block-size: var(--_h);
    border-radius: 0;
    -webkit-mask: var(--_wave) 0 50% / var(--_wl) 100% repeat-x;
    mask: var(--_wave) 0 50% / var(--_wl) 100% repeat-x;
    animation-name: wk-progress-wave;
    animation-duration: 1s;
    animation-timing-function: linear;
    animation-iteration-count: infinite;
  }
  .wk-progress--wavy .wk-progress__bar--1 { animation: wk-progress-bar1 2s infinite linear, wk-progress-wave 1s infinite linear; }
  .wk-progress--wavy .wk-progress__bar--2 { animation: wk-progress-bar2 2s infinite linear, wk-progress-wave 1s infinite linear; }
  @keyframes wk-progress-wave { to { -webkit-mask-position-x: var(--_wl); mask-position-x: var(--_wl); } }

  /* ── circular ── */
  .wk-progress--circular { display: inline-block; inline-size: var(--_size); block-size: var(--_size); }
  .wk-progress--circular svg { display: block; inline-size: 100%; block-size: 100%; overflow: visible; }
  .wk-progress__ring, .wk-progress__ring-track { stroke-linecap: round; }
  .wk-progress__ring { stroke: currentColor; }
  .wk-progress__ring-track { stroke: var(--wk-color-secondary-container); }
  .wk-progress--circular:not(.wk-progress--indeterminate) .wk-progress__ring {
    stroke-dasharray: max(0.0001, var(--_v)) 2;
    transition: stroke-dasharray var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial);
  }
  .wk-progress--circular:not(.wk-progress--indeterminate) .wk-progress__ring-track {
    stroke-dasharray: max(0, 1 - var(--_v) - var(--_gap) * 2) 2;
    stroke-dashoffset: calc((var(--_v) + var(--_gap)) * -1);
    transition:
      stroke-dasharray var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial),
      stroke-dashoffset var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial);
  }
  .wk-progress--circular.wk-progress--indeterminate svg { animation: wk-progress-rotate 1.6s linear infinite; }
  .wk-progress--circular.wk-progress--indeterminate .wk-progress__ring {
    stroke-dasharray: 0.05 1;
    animation: wk-progress-arc 1.6s var(--wk-ease-standard) infinite;
  }
  @keyframes wk-progress-arc {
    0% { stroke-dasharray: 0.03 1; stroke-dashoffset: 0; }
    50% { stroke-dasharray: 0.7 1; stroke-dashoffset: -0.15; }
    100% { stroke-dasharray: 0.03 1; stroke-dashoffset: -0.97; }
  }
  @keyframes wk-progress-rotate { to { rotate: 360deg; } }

  /* ── reduced motion: calm, still unmistakably busy ── */
  @media (prefers-reduced-motion: reduce) {
    .wk-progress--wavy .wk-progress__indicator { animation: none; }
    .wk-progress--linear.wk-progress--indeterminate .wk-progress__bar--2 { display: none; }
    .wk-progress--linear.wk-progress--indeterminate .wk-progress__bar--1 { translate: none; transform: none; animation: wk-progress-pulse 2s ease-in-out infinite; }
    .wk-progress--circular.wk-progress--indeterminate svg { animation-duration: 4s; }
    .wk-progress--circular.wk-progress--indeterminate .wk-progress__ring { animation: none; stroke-dasharray: 0.25 1; }
  }
  [data-wk-reduced-motion='true'] .wk-progress--wavy .wk-progress__indicator { animation: none; }
  [data-wk-reduced-motion='true'] .wk-progress--linear.wk-progress--indeterminate .wk-progress__bar--2 { display: none; }
  [data-wk-reduced-motion='true'] .wk-progress--linear.wk-progress--indeterminate .wk-progress__bar--1 { translate: none; transform: none; animation: wk-progress-pulse 2s ease-in-out infinite; }
  [data-wk-reduced-motion='true'] .wk-progress--circular.wk-progress--indeterminate svg { animation-duration: 4s; }
  [data-wk-reduced-motion='true'] .wk-progress--circular.wk-progress--indeterminate .wk-progress__ring { animation: none; stroke-dasharray: 0.25 1; }
  @keyframes wk-progress-pulse { 0%, 100% { opacity: 0.35; } 50% { opacity: 1; } }
}
</style>
