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
 * The LOOK is the native iOS 26/27 UISwitch, measured from the iOS 27 Simulator (three
 * converging sources — liquid_glass_widgets, Blotch #140, appetiteui's Figma system file):
 * track 63×28, thumb 37×24 white capsule, pressed lens 58×38 (taller than the track); iOS
 * systemGreen #34c759 light / #30d158 dark; the drag's colour flips at the midpoint. Rev 2's
 * lesson: Glisse's 62×26 shell draws its track smaller than the native capsule (the missing
 * width), and Glisse's backdrop-filter ON THE THUMB made it a backdrop root — the kit lens
 * inside saw nothing and read flat. iOS's mechanism avoids both: the lens is always under the
 * solid thumb, growing 37→58 as the lift rises, while the thumb fades INTO it and carries no
 * filter of its own. The lens is the KIT's WGlass engine (switchBubbleOptics('outset', 38, 28)
 * → bezel 17 — the strong iOS 27 rim) refracting the track and fill directly; the lab question
 * remains whether the kit engine carries these behaviours without the WebGL/SVG-filter
 * machinery the sources use.
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { SpringSimulation, switchBubbleOptics, type SpringConfig } from '@wavekit/core'

/** The lens material: iOS 26/27 Clear — 'the backdrop shows through, lensed and faintly split
 *  at the rim' (the kit's own description of the preset). A material (not surface/edge numbers)
 *  is what makes WGlass build its layered SVG displacement maps — without one the engine only
 *  ever applies the flat fallback frost (rev 3's lesson: the convex bubble's surface/edge
 *  numbers never triggered the real refraction). */
const LENS_MATERIAL = { preset: 'clear', curvature: 'convex', thickness: 'thin', frost: 'none' } as const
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
/** The iOS lens grows from the thumb's size (37) to its full 58: the rest scale of the lens layer. */
const LENS_REST = 37 / 59.2 // the lens at rest matches the thumb's box; grows to the full 59.2×38.4 (1.6×)
/** Travel fallbacks for environments without layout (jsdom, first paint). */
const NOMINAL_TRAVEL = { lens: 22, expand: 60 } as const // lens: 63 − 37 − 2 × 2 px (the native UISwitch travel)

// The kit-tuned lens for the native proportions (lens 58×38 over the 28 px track): bezel 17 —
// the strong iOS 27 rim — from the same helper the stable switch uses for its pressed bubble.
const lensOptics = switchBubbleOptics('outset', 38, 28)

let travel: number = NOMINAL_TRAVEL[props.mode]
let ro: ResizeObserver | undefined
const measure = () => {
  const track = trackEl.value
  const thumb = thumbEl.value
  if (!track || !thumb) return
  const box = track.getBoundingClientRect()
  if (props.mode === 'expand') {
    const measured = box.width - thumb.offsetWidth - 16 // 2 × 8 px inset
    travel = measured > 0 ? measured : NOMINAL_TRAVEL.expand
    return
  }
  // The native UISwitch travel: track − thumb − the 2 px insets each side (63 − 37 − 4 = 22).
  const measured = box.width - thumb.offsetWidth - 4
  travel = measured > 0 ? measured : NOMINAL_TRAVEL.lens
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
    // iOS's morph: the solid thumb fades INTO the lens that was always beneath it — the thumb
    // keeps its 37×24 capsule (no scale), the lens grows 37→58 (scale LENS_REST → 1) and the
    // face leaves. The thumb carries no backdrop-filter, so the lens sees the track and fill.
    const l = clamp01(lift.position)
    thumb.style.transform = `translate3d(${position.position * travel}px, -50%, 0)`
    if (faceEl.value) faceEl.value.style.opacity = String(1 - l)
    if (lensEl.value) {
      lensEl.value.style.opacity = String(l)
      lensEl.value.style.transform = `scale(${LENS_REST + (1 - LENS_REST) * l})`
    }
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
          <WGlass as="span" :material="LENS_MATERIAL" radius="auto" :bezel="7" :feather="0.6" tint="none" />
        </span>
        <span ref="faceEl" class="wk-labs-switch__face" />
      </span>
    </span>
  </button>
</template>

<style src="./labs-switch.css" />
