<script setup lang="ts">
/**
 * LABS — the liquid-glass switch studies. NOT part of the stable API: this component lives
 * outside `src/components`, is exported from no barrel, and exists to trial the two reference
 * switch behaviours in the kit's own engine before anything is promoted into WSwitch.
 *
 * Provenance (the two sources this lab reproduces):
 *  - `mode: 'lens'` — Glisse's Switch (github.com/0kzh/glisse, `src/switch.tsx`, MIT): the thumb
 *    idles at scale 0.65 with a white face; pressing LIFTS it (→ 0.9, the face fades) so it
 *    becomes a clear lens over the track; the thumb is DRAGGABLE — it follows the finger with a
 *    rubber band past the ends (overshoot ÷ 22), the fill colour flips at the MIDPOINT of the
 *    drag (before release), release commits by majority (value > 0.5), a tap toggles only within
 *    ±24 px of the track, and a vertical swipe is a scroll intent (the gesture cancels). Springs:
 *    position ≈ 1000/80, lift ≈ 2000/80.
 *  - `mode: 'expand'` — ui-layouts' GlassSwitch (ui-layouts.com/r/liquid-glass-controls.json):
 *    a COMPACT thumb that expands into glass while pressed or during the 0.28 s travel window
 *    (spring 490/30), and a track fill that turns GREEN when enabled (#30ba72). Reduced motion:
 *    no expansion, no travel window.
 *
 * The LOOK is Glisse's verbatim displayed spec (the first build was behaviour-faithful but
 * visually wrong — a huge thumb on a flat opaque track): 62×26 shown (drawn 160×67 at 26/67),
 * a 38×14 translucent track pill, the thumb drawn 146×92 shown at 0.65 (overhanging the track)
 * lifting to 0.9 — taller than the switch; the thumb frosts by the lift (blur 2px → 0.5px,
 * brightness 1.15 → 1, saturate 1.5, via the --_lift custom property the lift spring writes)
 * and carries Glisse's inset-shadow stack; iOS system greens (#30d158/#34c759). The lens is the
 * KIT's WGlass engine (the stable switch's pressed-bubble material, sized by the same
 * switchBubbleOptics helper) standing in for Glisse's optic lens — the lab question is whether
 * the kit engine carries these behaviours without the WebGL/SVG-filter machinery.
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { SpringSimulation, switchBubbleOptics, type SpringConfig } from '@wavekit/core'
import WGlass from '../../components/WGlass/WGlass.vue'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'

const props = withDefaults(
  defineProps<{
    /** The study to run: `lens` (Glisse's draggable lens thumb) or `expand` (ui-layouts' expanding thumb + green track). */
    mode?: 'lens' | 'expand'
    disabled?: boolean
    /** Accessible name (the stable switch's label slot equivalent, kept minimal for the lab). */
    label?: string
  }>(),
  { mode: 'lens', disabled: false, label: undefined },
)

const model = defineModel<boolean>({ default: false })
const emit = defineEmits<{ change: [value: boolean] }>()

const reduced = useReducedMotion()
const rootEl = ref<HTMLElement | null>(null)
const trackEl = ref<HTMLElement | null>(null)
const thumbEl = ref<HTMLElement | null>(null)
const faceEl = ref<HTMLElement | null>(null)
const fillEl = ref<HTMLElement | null>(null)
const lensEl = ref<HTMLElement | null>(null)

const pressed = ref(false)
/** ui-layouts' `traveling`: a 0.28 s window after the value flips, during which the thumb stays expanded. */
const traveling = ref(false)
let travelingTimer: ReturnType<typeof setTimeout> | undefined

/** UIKit-style spring: `response` (s) and damping fraction (the tabs' helper). */
function uikit(response: number, dampingFraction: number): SpringConfig {
  const w = (2 * Math.PI) / response
  return { stiffness: w * w, damping: 2 * dampingFraction * w, mass: 1 }
}
// Glisse: position 1000/80 (≈ response 0.2 s, ζ 1.26 — overdamped), lift 2000/80 (≈ 0.14 s, ζ 0.9).
const POS = uikit(0.2, 1)
const LIFT = uikit(0.15, 1)
// ui-layouts: 490/30 (ζ 0.68 — bouncy, the expansion's give).
const POP = uikit(0.3, 0.68)

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/* ── geometry ── */
/** Glisse's rest/lifted thumb scales. */
const REST_SCALE = 0.65
const LIFT_SCALE = 0.25 // added: 0.65 → 0.90
/** Travel fallbacks for environments without layout (jsdom, first paint). */
const NOMINAL_TRAVEL = { lens: 22.47, expand: 60 } as const // lens: 57.9 × 26/67 (Glisse's constant)

// The kit-tuned lens for these proportions (the lifted thumb ≈ 32 px tall over a 14 px track) —
// the same helper the stable switch uses for its pressed bubble.
const lensOptics = switchBubbleOptics('outset', 32, 14) // outset: the lens rides past the thumb edge (the stable switch's default)

let travel: number = NOMINAL_TRAVEL[props.mode]
let ro: ResizeObserver | undefined
const measure = () => {
  if (props.mode === 'expand') {
    const track = trackEl.value
    const thumb = thumbEl.value
    if (!track || !thumb) return
    const box = track.getBoundingClientRect()
    const measured = box.width - thumb.offsetWidth - 16 // 2 × 8 px inset
    travel = measured > 0 ? measured : NOMINAL_TRAVEL.expand
    return
  }
  // Glisse's geometry is fixed: the displayed height gives the scale (height = round(67 s, 2)),
  // and the travel is the constant 57.9 × s ≈ 22.47 px.
  const box = trackEl.value?.getBoundingClientRect()
  const s = box && box.height > 0 ? (box.height + 12) / 67 : 26 / 67
  travel = 57.9 * s
}

/* ── the springs, painted straight to styles (no re-render per frame) ── */
const position = new SpringSimulation(props.mode === 'lens' ? POS : POP, 0, { restDelta: 0.001, restSpeed: 0.01 })
const lift = new SpringSimulation(LIFT, 0, { restDelta: 0.001, restSpeed: 0.01 })
const color = new SpringSimulation(POS, 0, { restDelta: 0.001, restSpeed: 0.01 })
let raf = 0
let last = 0

function paint() {
  const thumb = thumbEl.value
  if (!thumb) return
  if (rootEl.value) rootEl.value.style.setProperty('--_lift', String(clamp01(lift.position)))
  if (props.mode === 'lens') {
    const s = REST_SCALE + LIFT_SCALE * clamp01(lift.position)
    thumb.style.transform = `translate3d(${position.position * travel}px, -50%, 0) scale(${s})`
    if (faceEl.value) faceEl.value.style.opacity = String(1 - 0.85 * clamp01(lift.position))
    if (lensEl.value) lensEl.value.style.opacity = String(clamp01(lift.position))
    if (fillEl.value) fillEl.value.style.opacity = String(clamp01(color.position))
  } else {
    thumb.style.transform = `translate3d(${position.position * travel}px, -50%, 0)`
  }
}

function step(now: number) {
  const dt = Math.min(0.032, (now - last) / 1000 || 0.016)
  last = now
  const a = position.step(dt)
  const b = lift.step(dt)
  const c = color.step(dt)
  paint()
  raf = a || b || c ? requestAnimationFrame(step) : 0
}
function kick() {
  paint() // jumps (reduced motion) show at once; springs continue in frames
  if (!raf) {
    last = performance.now()
    raf = requestAnimationFrame(step)
  }
}
/** A spring write that honours reduced motion (jumps land in the same frame). */
function drive(spring: SpringSimulation, value: number) {
  if (reduced.value) spring.jumpTo(value)
  else spring.setTarget(value)
  kick()
}

watch(model, () => {
  drive(position, model.value ? 1 : 0)
  drive(color, model.value ? 1 : 0)
  if (props.mode === 'expand' && !reduced.value) {
    traveling.value = true
    clearTimeout(travelingTimer)
    travelingTimer = setTimeout(() => (traveling.value = false), 280)
  }
})

/* ── the Glisse gesture: drag with a rubber band, commit by majority at release ── */
let gesture: { id: number; x: number; y: number; from: number; moved: boolean; at: number; scale: number } | null = null
let ignoreClick = false

function onPointerDown(e: PointerEvent) {
  if (props.disabled || e.button > 0 || gesture) return
  pressed.value = true
  drive(lift, 1)
  if (props.mode !== 'lens') return
  const el = rootEl.value!
  const box = el.getBoundingClientRect()
  gesture = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    from: model.value ? 1 : 0,
    moved: false,
    at: performance.now(),
    // The pointer moves in screen pixels, the thumb in the switch's own (a scaled switch's differ).
    scale: box.width && el.offsetWidth ? box.width / el.offsetWidth : 1,
  }
  el.setPointerCapture?.(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  if (!gesture || e.pointerId !== gesture.id) return
  const dx = (e.clientX - gesture.x) / gesture.scale
  const dy = Math.abs(e.clientY - gesture.y)
  // A quick vertical swipe is a scroll; once the gesture holds, the switch keeps it.
  if (!gesture.moved && dy > 10 && dy > Math.abs(dx) + 4) return cancelGesture()
  if (!gesture.moved && Math.abs(dx) < 4) return
  gesture.moved = true
  const value = gesture.from + dx / travel
  const overshoot = value < 0 ? value : value > 1 ? value - 1 : 0
  position.setTarget(clamp01(value) + overshoot / 22) // the rubber band past the ends
  color.setTarget(value > 0.5 ? 1 : 0) // the fill flips at the MIDPOINT, before release
  kick()
}

/** Glisse's `keep`: once the gesture holds (it moved, or the finger stayed), touch scrolling must not steal the drag. */
function onTouchMove(e: TouchEvent) {
  if (gesture && (gesture.moved || performance.now() - gesture.at > 140) && e.cancelable) e.preventDefault()
}

function cancelGesture() {
  if (!gesture) return
  ignoreClick = true
  gesture = null
  pressed.value = false
  drive(lift, 0)
}

function onPointerUp(e: PointerEvent) {
  if (props.mode === 'lens' && gesture && e.pointerId === gesture.id) {
    ignoreClick = true
    const { from, x, moved } = gesture
    const value = from + (e.clientX - x) / gesture.scale / travel
    // A drag lands where it's let go (majority rule); a tap counts only near the track.
    const box = rootEl.value!.getBoundingClientRect()
    const near = e.clientY >= box.top - 24 && e.clientY <= box.bottom + 24
    commit(moved ? value > 0.5 : near ? !model.value : undefined)
    return
  }
  pressed.value = false
  drive(lift, 0)
}

function commit(next?: boolean) {
  gesture = null
  pressed.value = false
  drive(lift, 0)
  if (next === undefined || next === model.value) {
    drive(position, model.value ? 1 : 0)
    drive(color, model.value ? 1 : 0)
    return
  }
  model.value = next
  emit('change', next)
}

/** ui-layouts' press state: pointer or Space/Enter (the expansion also rides the keyboard). */
function onKeydown(e: KeyboardEvent) {
  if (props.mode !== 'expand') return
  if (e.key === ' ' || e.key === 'Enter') pressed.value = true
}
function onKeyup() {
  if (props.mode === 'expand') pressed.value = false
}

function onClick() {
  if (ignoreClick) {
    ignoreClick = false
    return
  }
  if (props.disabled) return
  model.value = !model.value
  emit('change', model.value)
}

onMounted(() => {
  measure()
  ro = new ResizeObserver(measure)
  if (rootEl.value) ro.observe(rootEl.value)
  position.jumpTo(model.value ? 1 : 0)
  color.jumpTo(model.value ? 1 : 0)
  paint()
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  ro?.disconnect()
  clearTimeout(travelingTimer)
})
</script>

<template>
  <button
    ref="rootEl"
    type="button"
    role="switch"
    class="wk-labs-switch"
    :class="[`wk-labs-switch--${props.mode}`, { 'wk-labs-switch--on': model, 'wk-labs-switch--disabled': props.disabled }]"
    :aria-checked="model ? 'true' : 'false'"
    :aria-label="props.label"
    :disabled="props.disabled"
    :data-pressed="pressed ? '' : undefined"
    :data-traveling="traveling ? '' : undefined"
    @click="onClick"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="cancelGesture"
    @lostpointercapture="cancelGesture"
    @keydown="onKeydown"
    @keyup="onKeyup"
    @touchmove="onTouchMove"
  >
    <span ref="trackEl" class="wk-labs-switch__track" aria-hidden="true">
      <span ref="fillEl" class="wk-labs-switch__fill" />
    </span>
    <span ref="thumbEl" class="wk-labs-switch__thumb" aria-hidden="true">
      <span class="wk-labs-switch__grow" :data-expanded="pressed || traveling ? '' : undefined">
        <span ref="lensEl" class="wk-labs-switch__lens">
          <WGlass as="span" surface="convex-circle" edge="magnify" radius="auto" :bezel="lensOptics.bezel" tint="none" />
        </span>
        <span ref="faceEl" class="wk-labs-switch__face" />
      </span>
    </span>
  </button>
</template>

<style src="./labs-switch.css" />
