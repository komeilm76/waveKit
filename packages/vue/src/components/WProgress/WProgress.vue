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
import { svgToDataUrl, wavyCirclePath, wavyLineTile, wavyRingWaves } from '@wavekit/core'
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
    ? wavyCirclePath(c.value, c.value, r.value, amp.value * 0.6, wavyRingWaves(r.value, props.thickness))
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
