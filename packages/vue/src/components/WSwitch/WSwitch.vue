<script setup lang="ts" generic="T = boolean">
/**
 * WSwitch — binary on/off control (`role="switch"`).
 *
 * - Tap/click or Space/Enter to toggle; on touch & mouse you can also *drag* the thumb.
 * - The thumb grows while pressed and settles with a spatial spring; colours use an effects
 *   spring (no overshoot) — the Material 3 Expressive motion recipe.
 * - Optional subtle haptic tick on touch devices that support `navigator.vibrate`.
 * - Native forms (`name`): submits `value` (default `"on"`) only while on and enabled — exactly
 *   like a checkbox, so an off switch sends nothing — and returns to its initial state when the
 *   form is reset.
 * - `trueValue` / `falseValue`: model other values than true / false (e.g. `'yes'` / `'no'`).
 * - `readonly`: focusable and announced (`aria-readonly`), but can't be changed.
 * - `loading`: a spinner in the thumb, `aria-busy`, and no toggling until it clears — for switches
 *   that save immediately.
 * - `helper`: support text under the switch (replaced by the `error` message), linked with
 *   `aria-describedby`. `hint` is its deprecated alias.
 * - `size` (`xs`–`xl`), `orientation="vertical"` (upright track, "on" is up — like a wall
 *   switch; drag vertically) and `variant`: `inset` (default, M3 — thumb inside a tall track) or
 *   `outset` (thin track, larger raised thumb that overhangs it). `shape="square"`: rounded-square
 *   track and thumb (Vuetify's `inset="square"`), for both variants and every size.
 * - `indeterminate` (also `v-model:indeterminate`): neither on nor off — the thumb rests in the
 *   middle of the track, smaller and flat, with a dash. ARIA has no "mixed" switch, so while
 *   mixed the control is announced as a checkbox with `aria-checked="mixed"` (like Vuetify's native
 *   checkbox input); the next toggle (click, key, drag, from the middle) picks a side and emits
 *   `update:indeterminate` `false`. Disabled / read-only / loading keep it mixed.
 * - `glass` (or the site-wide setting): Liquid Glass. The track loses its outline and the handle is
 *   a white knob; while pressed or dragged it swells into a clear convex bubble the track colour
 *   refracts through (the bubble is laid out at its swollen size and scaled down at rest, so the
 *   glass is drawn 1:1). Every size, variant, shape and state keeps working.
 * - `glassCurvature`: `convex` (default) is that dome, which magnifies; `concave` is a dish that
 *   shrinks the track under it, its rim reaching outward, lit from below; at rest the knob is dimpled;
 *   `lip` is the switch's own profile (kube.io): convex on the outside, concave in the middle, so the
 *   centre zooms out while the edges refract — unlike the dish, its rim still refracts inward;
 *   `saddle` is convex from every direction, the rim wrapping outward round the whole edge (iOS 26's
 *   lifted bubble); `saddle-inverse` is concave along the travel (the ends reach outward) and convex
 *   across it, the rim crossing between the two bends through each corner. A vertical switch turns
 *   both saddles with its travel.
 * - `glassBubble`: the pressed bubble's size against the track. `inset` sits inside it, `onset` is as
 *   thick as the track, `outset` (default) overhangs it. Every size works with every curvature.
 */
import { dragSlop, switchBubbleOptics } from '@wavekit/core'
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useGlass } from '../../composables/useGlass.ts'
import type { GlassPreference } from '../../context.ts'
import { useExposedFocus } from '../../utils/focus.ts'
import { joinIds } from '../../utils/ids.ts'
import WGlass from '../WGlass/WGlass.vue'

// class/style go on the root; everything else (aria-*, data-*, listeners) on the switch itself,
// so e.g. `aria-label` names the control instead of being ignored on the <label>.
defineOptions({ name: 'WSwitch', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    disabled?: boolean
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
    /** `vertical`: the track stands upright and "on" is at the top. */
    orientation?: 'horizontal' | 'vertical'
    /** `inset` (thumb inside the track, M3) or `outset` (thin track, thumb overhangs it). */
    variant?: 'inset' | 'outset'
    /** `square`: rounded-square track and thumb instead of pills and circles. */
    shape?: 'round' | 'square'
    /** Show check / close icons inside the thumb. */
    icons?: boolean
    labelPosition?: 'start' | 'end'
    name?: string
    haptics?: boolean
    id?: string
    /** Error state; a string is also shown as the message under the switch (e.g. from `useForm`). */
    error?: string | boolean
    /** Support text under the switch (replaced by the `error` message). */
    helper?: string
    /** @deprecated Use `helper` (the name every other control uses); removed in the next major. */
    hint?: string
    /** Submitted with the form while on (default `"on"`). */
    value?: string | number
    /** Model value when on / off (default `true` / `false`). */
    trueValue?: T
    falseValue?: T
    /** Can't be changed, but stays focusable and announced. */
    readonly?: boolean
    /** Busy: spinner in the thumb, no toggling. */
    loading?: boolean
    /** Liquid Glass thumb (`true`, `'dark'` for white text); `false` opts out of the site-wide setting. */
    glass?: GlassPreference
    /** The glass bubble's shape: `convex` (default) magnifies the track through a dome; `concave` is a dish that shrinks it (the rim reaches outward too) and the resting knob is dimpled; `lip` is kube.io's switch profile — convex on the outside, concave in the middle, so the centre zooms out while the edges refract; `saddle` is convex from every direction, its rim wrapping outward; `saddle-inverse` is concave along the travel and convex across it. */
    glassCurvature?: 'convex' | 'concave' | 'lip' | 'saddle' | 'saddle-inverse'
    /** The glass bubble's size: `inset` (inside the track), `onset` (as thick as the track) or `outset` (default: it overhangs the track). */
    glassBubble?: 'inset' | 'onset' | 'outset'
  }>(),
  {
    glassCurvature: 'convex',
    glassBubble: 'outset',
    size: 'md',
    orientation: 'horizontal',
    variant: 'inset',
    shape: 'round',
    labelPosition: 'end',
    haptics: true,
    label: undefined,
    name: undefined,
    id: undefined,
    error: undefined,
    helper: undefined,
    hint: undefined,
    value: 'on',
    trueValue: undefined,
    falseValue: undefined,
    glass: undefined,
  },
)
// `as never`: vue-tsc can't resolve DefineModelDefault<T> for an unbound generic
const model = defineModel<T>({ default: false as never })
/** Mixed state: neither on nor off. Cleared by the next user toggle. */
const indeterminate = defineModel<boolean>('indeterminate', { default: false })
const emit = defineEmits<{ change: [value: boolean] }>()
defineSlots<{ default?: () => unknown }>()

const autoId = useId()
const switchId = computed(() => props.id ?? `wk-switch-${autoId}`)
const errorText = computed(() => (typeof props.error === 'string' ? props.error : ''))
const supportText = computed(() => errorText.value || props.helper || props.hint || '')
const supportId = computed(() => `${switchId.value}-${errorText.value ? 'error' : 'hint'}`)
/** On/off, whatever the model's values are. */
const isOn = (v: unknown) => (props.trueValue !== undefined ? v === props.trueValue : Boolean(v))
const on = computed(() => isOn(model.value))
const locked = computed(() => props.disabled || props.readonly || props.loading)
const glassTint = useGlass(() => props.glass)
/**
 * Liquid Glass: the knob squashes and stretches through its travel (iOS 26's toggle). A class
 * drives a one-shot keyframe for as long as the spatial spring moves; programmatic model writes
 * stretch too (the motion belongs to the value change, not to the gesture).
 */
const moving = ref(false)
let movingTimer: ReturnType<typeof setTimeout> | undefined
watch(on, () => {
  if (!glassTint.value) return
  moving.value = true
  clearTimeout(movingTimer)
  movingTimer = setTimeout(() => (moving.value = false), 500)
})
onBeforeUnmount(() => clearTimeout(movingTimer))
/** The concave bubble: clear, unfrosted, thin (its rim reaches outward only a little). */
const CONCAVE = { preset: 'clear', curvature: 'concave', thickness: 'thin', frost: 'none' } as const
/**
 * The lip bubble (kube.io's switch profile): a convex (magnifying) rim bevel with the whole-surface
 * lens overridden to minify — convex on the outside, concave in the middle, so the centre zooms out
 * while the edges refract. A true concave dish reaches outward at the rim too; the lip does not.
 * Composed fold-safely: at the rim the bevel's inward pull and the lens's outward pull oppose.
 */
const LIP = { preset: 'clear', curvature: 'convex', thickness: 'thin', frost: 'none' } as const
/** How much the lip's centre zooms out (the concave middle of kube.io's lip bezel). */
const LIP_ZOOM = 0.95
/**
 * The saddle bubble: a clear convex material whose bend WGlass turns per axis. `saddle`
 * (`saddleCorner: 'outward'`) bends convex along both axes, so the rim wraps outward round the whole
 * edge (iOS 26's lifted bubble); `saddle-inverse` ('direct') is concave along the travel and convex
 * across it. A vertical switch turns the pair with its travel.
 */
const SADDLE = { preset: 'clear', curvature: 'convex', thickness: 'thin', frost: 'none' } as const
/** Nominal knob box and track thickness (px) per variant and size, as in switch.css. */
const KNOB = { inset: { xs: 20, sm: 24, md: 32, lg: 40, xl: 48 }, outset: { xs: 14, sm: 16, md: 20, lg: 26, xl: 30 } } as const
const TRACK = { inset: KNOB.inset, outset: { xs: 10, sm: 12, md: 14, lg: 18, xl: 22 } } as const
/** The bubble's bezel and depth scale with its thickness across the track (as switch.css sizes it). */
const bubble = computed(() => switchBubbleOptics(props.glassBubble, KNOB[props.variant][props.size], TRACK[props.variant][props.size]))
const track = ref<HTMLElement | null>(null)
const pressed = ref(false)
/** Thumb offset (px from the off end) while dragging. */
const dragX = ref<number | null>(null)
const vertical = computed(() => props.orientation === 'vertical')
/** Gesture state; geometry and direction are read once at pointerdown, not on every move. */
let start: { pos: number; offset: number; travel: number; dir: number; pointerType: string; id: number; slop: number } | null = null
let suppressClick = false
let lastPointer = 'mouse'

function setValue(next: boolean, pointerType?: string) {
  if (locked.value) return
  // From the middle, either side is a decision — even the side the model already holds.
  const mixed = indeterminate.value
  if (!mixed && next === on.value) return
  if (mixed) indeterminate.value = false
  if (next !== on.value) {
    model.value = (next ? (props.trueValue ?? true) : (props.falseValue ?? false)) as never
    emit('change', next)
  }
  if (props.haptics && pointerType === 'touch' && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate?.(8)
  }
}

/** Nominal travel (track length − thumb length, as in switch.css) — used when there's no layout. */
const NOMINAL_TRAVEL = {
  inset: { xs: 12, sm: 16, md: 20, lg: 24, xl: 28 },
  outset: { xs: 12, sm: 14, md: 16, lg: 18, xl: 22 },
} as const
/** Thumb travel in px, measured so custom sizes (CSS variables) work too: track length − thumb length. */
function travelPx(el: HTMLElement): number {
  const thumb = el.querySelector<HTMLElement>('.wk-switch__thumb')
  const t = el.getBoundingClientRect()
  // offsetWidth/Height: layout size, unaffected by the thumb's transform
  const measured = thumb ? (vertical.value ? t.height - thumb.offsetHeight : t.width - thumb.offsetWidth) : 0
  return measured > 0 ? measured : NOMINAL_TRAVEL[props.variant][props.size]
}

function onPointerDown(e: PointerEvent) {
  // One pointer owns the gesture: a second finger neither restarts nor steers it.
  if (locked.value || e.button > 0 || start) return
  pressed.value = true
  const el = e.currentTarget as HTMLElement
  const travel = travelPx(el)
  // vertical: up is "on" (screen y grows downwards); horizontal: toward the inline end (RTL-aware)
  const dir = vertical.value ? -1 : getComputedStyle(el).direction === 'rtl' ? -1 : 1
  start = { pos: vertical.value ? e.clientY : e.clientX, offset: indeterminate.value ? travel / 2 : on.value ? travel : 0, travel, dir, pointerType: e.pointerType, id: e.pointerId, slop: dragSlop(e.pointerType) }
  el.setPointerCapture?.(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  if (!start || e.pointerId !== start.id) return
  const d = (vertical.value ? e.clientY : e.clientX) - start.pos
  // A tap that wobbles (a finger rolls ~5 px) must stay a tap — the pointer-specific slop decides.
  if (dragX.value === null && Math.abs(d) < start.slop) return
  // The thumb sits under the finger, so it tracks the finger's absolute travel (catching up on the
  // slop) rather than lagging it — "past halfway" means where the finger is.
  dragX.value = Math.min(start.travel, Math.max(0, start.offset + d * start.dir))
}

function onPointerUp(e: PointerEvent) {
  if (!start || e.pointerId !== start.id) return
  const s = start
  start = null
  pressed.value = false
  if (dragX.value !== null) {
    const next = dragX.value > s.travel / 2
    dragX.value = null
    suppressClick = true // the click that follows a drag must not toggle again
    setValue(next, s.pointerType)
    // Some browsers don't fire click after a captured drag — release the guard next tick.
    setTimeout(() => (suppressClick = false), 0)
  } else if (s.pointerType === 'touch') {
    // A plain tap: the native click will toggle; remember modality for haptics.
    lastPointer = 'touch'
  }
  ;(e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId)
}

/** Also bound to `lostpointercapture`: capture can vanish without pointerup/cancel, which would
 * otherwise leave `start` set and make the next plain hover drag the thumb. */
function onPointerCancel(e?: PointerEvent) {
  if (start && e && e.pointerId !== start.id) return
  start = null
  pressed.value = false
  dragX.value = null
}

const thumbStyle = computed(() => {
  if (dragX.value === null) return undefined
  const transform = vertical.value ? `translateY(${-dragX.value}px)` : `translateX(calc(${dragX.value}px * var(--_dir, 1)))`
  return { transform, transition: 'none' }
})
/** Native click: fired by tap, mouse click, Space/Enter and label clicks. */
function onNativeClick() {
  const p = lastPointer
  lastPointer = 'mouse'
  if (suppressClick) {
    suppressClick = false
    return
  }
  setValue(!on.value, p)
}

/* form reset: back to the value it had when the page loaded (a checkbox's defaultChecked) */
let initial: T = model.value
let form: HTMLFormElement | null = null
function onReset() {
  if (model.value === initial) return
  model.value = initial
  emit('change', isOn(initial)) // the model ref is stale right after the write
}
onMounted(() => {
  initial = model.value
  form = (track.value as HTMLButtonElement | null)?.form ?? null
  form?.addEventListener('reset', onReset)
})
onBeforeUnmount(() => form?.removeEventListener('reset', onReset))
defineExpose({ focus: useExposedFocus() })
</script>

<template>
  <label
    :class="[
      'wk-switch',
      `wk-switch--${size}`,
      {
        // mixed wins: the on-styles (track colour, thumb at the end) don't apply in the middle
        'wk-switch--on': on && !indeterminate,
        'wk-switch--disabled': disabled,
        'wk-switch--start': labelPosition === 'start',
        'wk-switch--error': !!error,
        'wk-switch--readonly': readonly,
        'wk-switch--loading': loading,
        'wk-switch--vertical': orientation === 'vertical',
        'wk-switch--outset': variant === 'outset',
        'wk-switch--square': shape === 'square',
        'wk-switch--indeterminate': indeterminate,
        'wk-switch--glass': glassTint,
        'wk-switch--glass-dark': glassTint === 'dark',
        'wk-switch--glass-concave': glassTint && glassCurvature === 'concave',
        'wk-switch--moving': glassTint && moving,
        [`wk-switch--bubble-${glassBubble}`]: !!glassTint,
      },
      $attrs.class,
    ]"
    :style="($attrs.style as any)"
    :for="switchId"
  >
    <button
      :id="switchId"
      ref="track"
      type="button"
      :role="indeterminate ? 'checkbox' : 'switch'"
      class="wk-switch__track"
      :aria-checked="indeterminate ? 'mixed' : on ? 'true' : 'false'"
      :disabled="disabled"
      :data-pressed="pressed ? '' : undefined"
      :data-dragging="dragX !== null ? '' : undefined"
      @click="onNativeClick"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
      @lostpointercapture.self="onPointerCancel"
      v-bind="{ ...$attrs, class: undefined, style: undefined }"
      :aria-invalid="error ? 'true' : undefined"
      :aria-readonly="readonly ? 'true' : undefined"
      :aria-busy="loading ? 'true' : undefined"
      :aria-describedby="joinIds($attrs['aria-describedby'], supportText ? supportId : undefined)"
    >
      <span class="wk-switch__thumb" :style="thumbStyle">
        <span class="wk-switch__handle">
          <svg v-if="loading" class="wk-switch__spinner" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <circle cx="12" cy="12" r="8" />
          </svg>
          <svg v-else-if="indeterminate" class="wk-switch__icon wk-switch__icon--mixed" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M6 11h12v2H6Z" />
          </svg>
          <svg v-else-if="icons" class="wk-switch__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path v-if="on" d="M9.55 18 3.85 12.3l1.43-1.43 4.27 4.28 9.17-9.18 1.43 1.43Z" />
            <path v-else d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" />
          </svg>
        </span>
        <!-- The pressed bubble, concave: a dish (a concave material: its rim reaches outward, which a
             filter on the element itself could not show, so it refracts on a padded inner layer). -->
        <WGlass
          v-if="glassTint && glassCurvature === 'concave'"
          as="span"
          class="wk-switch__bubble"
          radius="auto"
          :bezel="bubble.bezel"
          :material="CONCAVE"
          tint="none"
        />
        <!-- The pressed bubble, lip: a convex bevel whose whole-surface lens is overridden to minify
             (convex on the outside, concave in the middle — kube.io's switch). Unlike the dish, its
             rim still refracts inward; unlike the dome, its centre zooms out. -->
        <WGlass
          v-else-if="glassTint && glassCurvature === 'lip'"
          as="span"
          class="wk-switch__bubble"
          radius="auto"
          :bezel="bubble.bezel"
          :material="LIP"
          :zoom="LIP_ZOOM"
          tint="none"
        />
        <!-- The pressed bubble, saddle / saddle-inverse: a convex bevel whose bend WGlass turns per
             axis — `saddle` stays convex every way (the rim wraps outward round the whole edge);
             `saddle-inverse` is concave along the travel and convex across it, its rim crossing
             between the two bends through each corner. -->
        <WGlass
          v-else-if="glassTint && (glassCurvature === 'saddle' || glassCurvature === 'saddle-inverse')"
          as="span"
          class="wk-switch__bubble"
          radius="auto"
          :bezel="bubble.bezel"
          :material="SADDLE"
          :saddle="(glassCurvature === 'saddle') !== vertical ? 'x' : 'y'"
          :saddle-corner="glassCurvature === 'saddle' ? 'outward' : 'direct'"
          tint="none"
        />
        <!-- The pressed bubble, convex: clear (no wash), a slight red/blue split at its rim. -->
        <WGlass
          v-else-if="glassTint"
          as="span"
          class="wk-switch__bubble"
          edge="magnify"
          surface="convex-circle"
          radius="auto"
          :bezel="bubble.bezel"
          :thickness="bubble.thickness"
          :min-scale="0.5"
          :blur="0"
          :specular="0.7"
          :dispersion="0.3"
          tint="none"
        />
      </span>
    </button>
    <span v-if="label || $slots.default" class="wk-switch__label"><slot>{{ label }}</slot></span>
    <!-- like a checkbox: nothing is submitted while off or disabled -->
    <input v-if="name && on" type="hidden" :name="name" :value="value" :disabled="disabled" />
    <span
      v-if="supportText"
      :id="supportId"
      :class="['wk-support-text', { 'wk-support-text--error': !!errorText }]"
      aria-hidden="true"
    >{{ supportText }}</span>
  </label>
</template>
