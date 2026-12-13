<script setup lang="ts">
/**
 * WRating — pick a score with stars (or any icon).
 *
 *  - Built on native radio buttons: Tab enters the group once, arrow keys move and select, and the
 *    value is submitted with `name`. Every star has an accessible name ("3 stars" — `itemLabel`).
 *  - `half` allows half steps. Each star has two hit areas, mirrored in RTL.
 *  - Hover previews the score (mouse/pen only, so a tap never leaves a sticky preview).
 *  - `clearable`: tapping the current score, or Backspace/Delete, clears it to 0.
 *  - `readonly` displays any value, including fractions such as 4.3: an image with a text
 *    alternative ("Rating: 4.3 out of 5"), still submitted with `name`.
 *  - Custom shapes: the `icon` slot gets `{ filled }` and is drawn twice, outlined and filled.
 *  - `color` picks the colour role of the filled stars (default primary). The CSS hook behind it,
 *    `--wk-rating-color`, also accepts any colour.
 *  - In forms: `error` (a required rating left empty) outlines the empty stars in the error colour and
 *    sets `aria-invalid`; `blur` fires once when focus leaves the stars; exposed `focus()`.
 *  - Motion: the score flows from star to star in the direction of the change, and stars newly
 *    chosen pop as they land (never for a hover preview; off under reduced motion).
 *  - `glass` (or the site-wide setting; liquid-glass.md §19): the stars sit on a capsule of glass,
 *    and the default star is glass too: clear frosted glass when empty, a tinted gem when filled.
 *    Pressing a star swells a clear convex lens over it (as the glass switch's knob), which springs
 *    back on release.
 */
import { computed, nextTick, onBeforeUnmount, ref, useId, useSlots, watch } from 'vue'
import { focusLeaves, useExposedFocus } from '../../utils/focus.ts'
import { useGlass } from '../../composables/useGlass.ts'
import type { GlassPreference } from '../../context.ts'
import WGlass from '../WGlass/WGlass.vue'
import { useGlassTouch } from '../../utils/glassTouch.ts'

defineOptions({ name: 'WRating' })

const props = withDefaults(
  defineProps<{
    length?: number
    half?: boolean
    readonly?: boolean
    disabled?: boolean
    clearable?: boolean
    size?: 'sm' | 'md' | 'lg'
    /** Colour role of the filled stars. Default primary. */
    color?: 'primary' | 'secondary' | 'tertiary' | 'error' | 'success' | 'warning'
    /** Accessible name of the group. */
    label?: string
    name?: string
    /** Accessible name per value. Default: "1 star", "2.5 stars". */
    itemLabel?: (value: number) => string
    /** Error state (`aria-invalid`, error-coloured stars), e.g. from `useForm`. A string message is not rendered: show it next to the rating. */
    error?: string | boolean
    /** Liquid Glass (`true` adaptive, `'dark'` white text over photos); `false` opts out of the site-wide setting. */
    glass?: GlassPreference
  }>(),
  { length: 5, size: 'md', color: undefined, label: 'Rating', name: undefined, itemLabel: undefined, error: undefined, glass: undefined },
)
const glassTint = useGlass(() => props.glass)
/** The star box per size (px, as in rating.css): the capsule's rim and the press lens scale with it. */
const STAR = { sm: 24, md: 32, lg: 40 } as const
const capsule = computed(() => {
  const bezel = Math.round(STAR[props.size] * 0.4)
  return { as: 'span', class: 'wk-glass-layer wk-glass-layer--thin', radius: 'auto' as const, bezel, thickness: Math.round(bezel * 1.5), blur: 2, specular: 0.55, tint: glassTint.value ?? undefined }
})
const emit = defineEmits<{ blur: [e: FocusEvent] }>()
const model = defineModel<number>({ default: 0 })
defineSlots<{ icon?: (p: { filled: boolean }) => unknown }>()

const autoName = `wk-rating-${useId()}`
const groupName = computed(() => props.name ?? autoName)
const hover = ref<number | null>(null)
const shown = computed(() => (hover.value ?? model.value) || 0)
const values = (i: number) => (props.half ? [i - 0.5, i] : [i])
const labelFor = (v: number) => props.itemLabel?.(v) ?? `${v} ${v === 1 ? 'star' : 'stars'}`
const fill = (i: number) => `${Math.round(Math.min(1, Math.max(0, shown.value - (i - 1))) * 100)}%`
/** Glass draws the default star as a glass gem (a custom `icon` keeps its own shape). */
const slots = useSlots()
const gem = computed(() => glassTint.value !== null && !slots.icon)

/* ── motion: the fill flows from star to star; stars newly chosen pop ──
   A star's delay is its place in the direction of the change (the 1st star to change: 0), so a
   jump from 1 to 5 runs left to right and 5 to 1 runs back; capped so a long sweep stays quick. */
const FLOW_STEP = 35
function flowDelay(i: number, from: number, to: number): number {
  const order = to > from ? i - 1 - Math.floor(from) : Math.ceil(from) - i
  return Math.min(4, Math.max(0, order)) * FLOW_STEP
}
let flowFrom = 0
watch(shown, (_, old) => (flowFrom = old), { flush: 'sync' })
const fillStyle = (i: number) => ({ inlineSize: fill(i), transitionDelay: `${flowDelay(i, flowFrom, shown.value)}ms` })
/** Stars newly chosen by a commit (a hover preview never pops): those in (from, to]. */
const pop = ref<{ from: number; to: number } | null>(null)
const popped = (i: number) => pop.value !== null && i > pop.value.from && i - (props.half ? 0.5 : 0) <= pop.value.to
let popTimer: ReturnType<typeof setTimeout> | undefined
watch(model, (to, from) => {
  clearTimeout(popTimer)
  pop.value = null
  if (props.readonly || !(to > (from ?? 0))) return
  // A frame without the class first, so a pop already running restarts.
  void nextTick(() => {
    pop.value = { from: from ?? 0, to }
    popTimer = setTimeout(() => (pop.value = null), 700 + 4 * FLOW_STEP)
  })
})
onBeforeUnmount(() => clearTimeout(popTimer))
const alt = computed(() => `${props.label}: ${Number(model.value.toFixed(2))} out of ${props.length}`)
const editable = computed(() => !props.readonly && !props.disabled)
// The press that shows a star's lens: tracked per star, as iOS applies `:active` unreliably.
const glassTouch = useGlassTouch({ swell: 0, enabled: () => glassTint.value !== null && editable.value })
const rootStyle = computed(() => (props.color ? { '--wk-rating-color': `var(--wk-color-${props.color})` } : undefined))

function onClick(v: number) {
  if (!editable.value) return
  // Clicking the checked radio fires no `change`: that's the "tap the current score to clear" case.
  if (props.clearable && model.value === v) model.value = 0
}
function onChange(v: number) {
  if (editable.value) model.value = v
}
function onKeydown(e: KeyboardEvent) {
  if (props.clearable && editable.value && (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0')) {
    e.preventDefault()
    model.value = 0
  }
}
function onFocusout(e: FocusEvent) {
  if (focusLeaves(e, e.currentTarget as Element)) emit('blur', e)
}
defineExpose({ focus: useExposedFocus() })
function onEnter(e: PointerEvent, v: number) {
  if (editable.value && e.pointerType !== 'touch') hover.value = v
}
</script>

<template>
  <div
    v-if="readonly"
    :class="['wk-rating', `wk-rating--${size}`, 'wk-rating--readonly', { 'wk-rating--disabled': disabled, 'wk-rating--glass': !!glassTint, 'wk-rating--glass-dark': glassTint === 'dark' }]"
    :style="rootStyle"
    role="img"
    :aria-label="alt"
  >
    <WGlass v-if="glassTint" v-bind="capsule" aria-hidden="true" />
    <span v-for="i in length" :key="i" class="wk-rating__item" aria-hidden="true">
      <span class="wk-rating__star">
        <span v-if="gem" class="wk-rating__icon wk-rating__icon--empty wk-rating__icon--gem"><span class="wk-rating__gem-edge" /><span class="wk-rating__gem-body" /><span class="wk-rating__gem-rim" /></span>
        <span v-else class="wk-rating__icon wk-rating__icon--empty"><slot name="icon" :filled="false"><svg viewBox="0 0 24 24" focusable="false"><path d="m8.85 16.83 3.15-1.9 3.15 1.93-.83-3.6 2.78-2.4-3.65-.33L12 7.13l-1.45 3.38-3.65.33 2.78 2.42ZM5.83 21l1.62-7.03L2 9.24l7.2-.63L12 2l2.8 6.63 7.2.63-5.45 4.73L18.18 21 12 17.27Z" /></svg></slot></span>
        <span class="wk-rating__fill" :style="fillStyle(i)">
          <span v-if="gem" class="wk-rating__icon wk-rating__icon--filled wk-rating__icon--gem"><span class="wk-rating__gem-body" /><span class="wk-rating__gem-rim" /></span>
          <span v-else class="wk-rating__icon wk-rating__icon--filled"><slot name="icon" :filled="true"><svg viewBox="0 0 24 24" focusable="false"><path d="m5.83 21 1.62-7.03L2 9.24l7.2-.63L12 2l2.8 6.63 7.2.63-5.45 4.73L18.18 21 12 17.27Z" /></svg></slot></span>
        </span>
      </span>
    </span>
    <input v-if="name" type="hidden" :name="name" :value="model" />
  </div>
  <div
    v-else
    :class="[
      'wk-rating',
      `wk-rating--${size}`,
      { 'wk-rating--disabled': disabled, 'wk-rating--half': half, 'wk-rating--error': !!error, 'wk-rating--glass': !!glassTint, 'wk-rating--glass-dark': glassTint === 'dark' },
    ]"
    :style="rootStyle"
    role="radiogroup"
    :aria-label="label"
    :aria-disabled="disabled ? 'true' : undefined"
    :aria-invalid="error ? 'true' : undefined"
    @pointerleave="hover = null"
    @keydown="onKeydown"
    @focusout="onFocusout"
  >
    <WGlass v-if="glassTint" v-bind="capsule" aria-hidden="true" />
    <span
      v-for="i in length"
      :key="i"
      :class="['wk-rating__item', { 'wk-rating__item--on': shown >= i - (half ? 0.5 : 0), 'wk-rating__item--pop': popped(i) }]"
      :style="popped(i) ? { '--_delay': `${flowDelay(i, pop!.from, pop!.to)}ms` } : undefined"
      v-on="glassTouch"
    >
      <!-- The star itself (its box is exactly the star: the fill's width and the lens are relative to it). -->
      <span class="wk-rating__star" aria-hidden="true">
        <span v-if="gem" class="wk-rating__icon wk-rating__icon--empty wk-rating__icon--gem"><span class="wk-rating__gem-edge" /><span class="wk-rating__gem-body" /><span class="wk-rating__gem-rim" /></span>
        <span v-else class="wk-rating__icon wk-rating__icon--empty"><slot name="icon" :filled="false"><svg viewBox="0 0 24 24" focusable="false"><path d="m8.85 16.83 3.15-1.9 3.15 1.93-.83-3.6 2.78-2.4-3.65-.33L12 7.13l-1.45 3.38-3.65.33 2.78 2.42ZM5.83 21l1.62-7.03L2 9.24l7.2-.63L12 2l2.8 6.63 7.2.63-5.45 4.73L18.18 21 12 17.27Z" /></svg></slot></span>
        <span class="wk-rating__fill" :style="fillStyle(i)">
          <span v-if="gem" class="wk-rating__icon wk-rating__icon--filled wk-rating__icon--gem"><span class="wk-rating__gem-body" /><span class="wk-rating__gem-rim" /></span>
          <span v-else class="wk-rating__icon wk-rating__icon--filled"><slot name="icon" :filled="true"><svg viewBox="0 0 24 24" focusable="false"><path d="m5.83 21 1.62-7.03L2 9.24l7.2-.63L12 2l2.8 6.63 7.2.63-5.45 4.73L18.18 21 12 17.27Z" /></svg></slot></span>
        </span>
        <!-- The pressed lens: convex, clear (no wash), a slight red/blue split at its rim. -->
        <WGlass
          v-if="glassTint"
          as="span"
          aria-hidden="true"
          class="wk-rating__bubble"
          edge="magnify"
          surface="convex-circle"
          radius="auto"
          :bezel="Math.round(STAR[size] * 0.5)"
          :thickness="Math.round(STAR[size] * 0.42)"
          :min-scale="0.5"
          :blur="0"
          :specular="0.7"
          :dispersion="0.3"
          tint="none"
          />
      </span>
      <label
        v-for="v in values(i)"
        :key="v"
        :class="['wk-rating__hit', { 'wk-rating__hit--start': half && v % 1 !== 0, 'wk-rating__hit--end': half && v % 1 === 0 }]"
        @pointerenter="onEnter($event, v)"
      >
        <input
          class="wk-rating__input"
          type="radio"
          :name="groupName"
          :value="v"
          :checked="model === v"
          :disabled="disabled"
          :aria-label="labelFor(v)"
          @click="onClick(v)"
          @change="onChange(v)"
        />
      </label>
    </span>
  </div>
</template>
