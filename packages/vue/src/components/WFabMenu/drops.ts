/**
 * The Liquid Glass FAB menu's motion: each action buds off as a drop of glass and flows out into
 * its capsule.
 *
 * - Every action is laid out at its full size, and its glass is never resized or scaled out of
 *   shape: the drop is a shape cut out of it (`clipGlass`: the lens's inset, the refraction layer
 *   shifted back), so the refraction and rim maps stay true. The corners are always half the drop's
 *   shorter side — a circle, a slightly tall drop, then the capsule — never a radius that jumps.
 * - While it is cut out, the drop is frosted glass on a span of its own shape (`.wk-fab-menu__drop`):
 *   Chromium rounds a backdrop filter by its own element only, so a refraction cut out by a lens
 *   would show the lens's square corners. The refraction fades in once the drop is the capsule.
 * - Nothing is transformed (a transformed or scaled action would not change that, but there is no
 *   need): the bud's size is in the cut, the rise an offset.
 * - Closest action first, 45 ms apart: each starts as a small round drop just below its place (at the
 *   FAB's top for the first, at the previous action for the rest), rises into place on a spring
 *   (its overshoot is a small bob of the whole action, never a stretch), is a little taller than
 *   wide while it moves fastest, and flows out sideways from the FAB's edge into the capsule.
 * - The glass fades in layer by layer (`--_fade` on the action, read by fab-menu.css: the refraction
 *   layer, the rim light and the content each take it; an opacity on an ancestor of the refraction
 *   layer would make it refract nothing until fully opaque). The shadow comes in as the capsule fills.
 * - The icon and label come into focus inside the drop (clipped to it) once it is half open.
 * - Closing runs it back, farthest first and quicker: each action folds into a drop and sinks into
 *   the one below, the last into the FAB.
 * - Interrupting continues from where every action is; reduced motion is a 150 ms fade.
 */
import { SpringSimulation, type SpringConfig } from '@wavekit/core'
import { clipGlass } from '../WGlass/clip.ts'

/** UIKit-style spring: `response` (s) and damping fraction. */
function uikit(response: number, dampingFraction: number): SpringConfig {
  const w = (2 * Math.PI) / response
  return { stiffness: w * w, damping: 2 * dampingFraction * w, mass: 1 }
}
/** Rising: ζ 0.78, a small bob as it lands (≈ 3 % of the rise). */
export const DROP_RISE = uikit(0.46, 0.78)
/** Sinking back: critically damped and quicker. */
export const DROP_SINK = uikit(0.32, 1)
/** Between two actions, opening (closest first) and closing (farthest first), in s. */
export const RISE_STAGGER = 0.045
export const SINK_STAGGER = 0.03
/** How far below its place an action starts, as a share of its height, and how small. */
const RISE = 0.55
const BUD = 0.5
const FADE_MS = 150
const MAX_STEP = 0.04
/** From here on the drop is the whole capsule (spread is 1, the pinch 0, the bud full size). */
const LENS_FROM = 0.92
/** The drop's cut, for its shadow (read by fab-menu.css). */
const CUT_VARS = ['--_cut-t', '--_cut-l', '--_cut-r', '--_cut-round', '--_lensed'] as const

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
/** 0 → 1 with zero slope at both ends. */
const smooth = (x: number) => {
  const v = clamp01(x)
  return v * v * (3 - 2 * v)
}

export interface DropFrame {
  /** Offset along the block axis (px, positive is down). */
  y: number
  /** How large the drop is (0.5 … 1): folded into its size, never a `scale()` (see below). */
  scale: number
  /** The drop's size inside the action's box (px), held at its end-bottom corner (the FAB's side). */
  width: number
  height: number
  /** Corner radius (px): always half the shorter side. */
  radius: number
  fade: number
  /** The content (icon and label). */
  content: { opacity: number; blur: number }
  /** The shadow, as the capsule fills (0 … 1). */
  landed: number
  /**
   * The refraction and the lit rim (0 … 1): only once the drop is the whole capsule (it is from
   * t = 0.92). Until then the drop is frosted glass of its own shape (fab-menu.css,
   * `.wk-fab-menu__drop`): Chromium clips a backdrop filter to the border box and corners of its own
   * element only, so the refraction layer, cut out by its lens, showed the lens's square corners.
   */
  lensed: number
}

/**
 * One action at spring position `p` (0 closed … 1 open; may overshoot while rising) in a `w` × `h` box.
 * Pure, so it is tested on its own.
 */
export function dropFrame(p: number, w: number, h: number): DropFrame {
  const t = clamp01(p)
  // Out from the FAB's edge sideways once it has mostly risen: a liquid fills its way out.
  const spread = smooth((t - 0.3) / 0.62)
  // Taller than wide while it moves fastest (a drop), from round at rest.
  const pinch = 0.16 * Math.sin(Math.PI * clamp01(t / 0.6)) ** 2 * (1 - spread)
  // Budding: the drop grows from half size. Folded into the cut, not a transform: under a transformed
  // ancestor Chromium clips the refraction layer to the lens's box instead of its rounded corners
  // (a faint rectangle around every growing drop).
  const scale = BUD + (1 - BUD) * smooth(t / 0.7)
  const width = Math.min(w, h * (1 - pinch) + (w - h) * spread) * scale
  const height = h * scale
  return {
    // Past its place (p > 1) the whole action bobs up a little; the shape never stretches.
    y: (1 - p) * RISE * h,
    scale,
    width,
    height,
    radius: Math.min(width, height) / 2,
    fade: smooth(t / 0.3),
    content: { opacity: smooth((t - 0.45) / 0.45), blur: 3 * (1 - smooth((t - 0.35) / 0.6)) },
    landed: smooth((t - 0.75) / 0.25),
    lensed: smooth((t - LENS_FROM) / (1 - LENS_FROM)),
  }
}

interface Drop {
  el: HTMLElement
  spring: SpringSimulation
  /** Seconds left before this action starts. */
  wait: number
  w: number
  h: number
  fade: number
}

export interface FabDropsOptions {
  /** The action buttons, closest to the FAB first. */
  items: () => HTMLElement[]
  reduced: () => boolean
  /** Right-to-left: the drop is held at the left edge. */
  rtl: () => boolean
}

export function createFabDrops(o: FabDropsOptions) {
  let drops: Drop[] = []
  let raf = 0
  let last = -1
  let phase: 'open' | 'close' = 'close'
  let done: (() => void) | null = null

  function parts(el: HTMLElement) {
    return {
      glass: el.querySelector<HTMLElement>(':scope > .wk-glass'),
      drop: el.querySelector<HTMLElement>(':scope > .wk-fab-menu__drop'),
      content: el.querySelector<HTMLElement>(':scope > .wk-fab-menu__content'),
    }
  }

  function clear(d: Drop) {
    const { glass, drop, content } = parts(d.el)
    d.el.style.insetBlockStart = ''
    if (drop) {
      drop.style.inset = ''
      drop.style.borderRadius = ''
    }
    d.el.style.removeProperty('--_fade')
    d.el.style.removeProperty('--_landed')
    for (const v of CUT_VARS) d.el.style.removeProperty(v)
    if (glass) clipGlass(glass, null)
    if (content) {
      content.style.clipPath = ''
      content.style.opacity = ''
      content.style.filter = ''
    }
  }

  function paint(d: Drop) {
    const { glass, drop, content } = parts(d.el)
    if (o.reduced()) {
      clear(d)
      d.el.style.setProperty('--_fade', String(Math.round(d.fade * 1000) / 1000))
      return
    }
    const f = dropFrame(d.spring.position, d.w, d.h)
    const start = d.w - f.width
    const top = d.h - f.height
    // Inset from the top, right, bottom, left: held at the end-bottom corner (the FAB's side).
    const sides: [number, number, number, number] = o.rtl() ? [top, start, 0, 0] : [top, 0, 0, start]
    // An offset, not a transform: under any transformed ancestor (translate or scale) Chromium clips
    // the refraction layer to the lens's box instead of its rounded corners (a faint rectangle around
    // every moving drop). The action is `position: relative`, out of its list's flow: nothing reflows.
    d.el.style.insetBlockStart = `${Math.round(f.y * 100) / 100}px`
    d.el.style.setProperty('--_fade', String(Math.round(f.fade * 1000) / 1000))
    d.el.style.setProperty('--_landed', String(Math.round(f.landed * 1000) / 1000))
    // The shadow (the glass's ::after, outside its clip) follows the drop: fab-menu.css reads these.
    d.el.style.setProperty('--_cut-t', `${Math.round(top * 100) / 100}px`)
    d.el.style.setProperty('--_cut-l', `${Math.round(sides[3] * 100) / 100}px`)
    d.el.style.setProperty('--_cut-r', `${Math.round(sides[1] * 100) / 100}px`)
    d.el.style.setProperty('--_cut-round', `${Math.round(f.radius * 100) / 100}px`)
    d.el.style.setProperty('--_lensed', String(Math.round(f.lensed * 1000) / 1000))
    // The frosted drop: its own box and corners (a backdrop filter is rounded by its own element only).
    if (drop) {
      drop.style.inset = sides.map((v) => `${Math.round(v * 100) / 100}px`).join(' ')
      drop.style.borderRadius = `${Math.round(f.radius * 100) / 100}px`
    }
    // The lens takes the cut too, so nothing of it shows outside the drop while it fades in.
    if (glass) clipGlass(glass, sides, f.radius, f.lensed)
    if (content) {
      content.style.clipPath = `inset(${sides.map((v) => `${Math.round(v * 100) / 100}px`).join(' ')} round ${Math.round(f.radius * 100) / 100}px)`
      content.style.opacity = String(Math.round(f.content.opacity * 1000) / 1000)
      content.style.filter = f.content.blur > 0.01 && f.content.opacity > 0 ? `blur(${Math.round(f.content.blur * 100) / 100}px)` : ''
    }
  }

  function frame(ts?: number) {
    const now = typeof ts === 'number' && Number.isFinite(ts) ? ts : performance.now()
    const dt = last < 0 ? 1 / 60 : Math.min(MAX_STEP, Math.max(0, (now - last) / 1000))
    last = now
    let moving = false
    for (const d of drops) {
      if (!d.el.isConnected) continue
      if (d.wait > 0) {
        d.wait -= dt
        moving = true
        paint(d)
        continue
      }
      if (o.reduced()) {
        d.fade = clamp01(d.fade + ((phase === 'open' ? 1 : -1) * dt * 1000) / FADE_MS)
        moving ||= phase === 'open' ? d.fade < 1 : d.fade > 0
      } else {
        const going = d.spring.step(dt)
        // Closing is over once the drop has sunk out of sight (it would only settle unseen).
        moving ||= going && !(phase === 'close' && d.spring.position < 0.01)
      }
      paint(d)
    }
    if (moving) {
      raf = requestAnimationFrame(frame)
      return
    }
    raf = 0
    // Open: the actions are as laid out, so their motion styles go. Closed: they stay invisible
    // (faded out) until the list is hidden, then go too.
    if (phase === 'open') drops.forEach(clear)
    const cb = done
    done = null
    cb?.()
  }

  /** Run the actions out (`open`) or back in (`close`); `onDone` when they have settled. */
  function run(next: 'open' | 'close', onDone: () => void) {
    const els = o.items()
    const target = next === 'open' ? 1 : 0
    const stagger = next === 'open' ? RISE_STAGGER : SINK_STAGGER
    const n = els.length
    drops = els.map((el, i) => {
      const old = drops.find((d) => d.el === el)
      const spring = old?.spring ?? new SpringSimulation(DROP_RISE, next === 'open' ? 0 : 1, { restDelta: 0.001, restSpeed: 0.01 })
      spring.config = next === 'open' ? DROP_RISE : DROP_SINK
      spring.setTarget(target)
      // Layout size (transform-free), read once as the run starts.
      return { el, spring, wait: (next === 'open' ? i : n - 1 - i) * stagger, w: el.offsetWidth, h: el.offsetHeight, fade: old?.fade ?? (next === 'open' ? 0 : 1) }
    })
    phase = next
    done = onDone
    if (raf) cancelAnimationFrame(raf)
    last = -1
    drops.forEach(paint)
    raf = requestAnimationFrame(frame)
  }

  /** Stop and drop every inline style (unmount, or the glass turned off). */
  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    drops.forEach(clear)
    drops = []
    done = null
  }

  return { run, stop, clear: () => drops.forEach(clear) }
}
