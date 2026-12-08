/**
 * FLIP (First, Last, Invert, Play) for layout and shared-element transitions.
 *
 * Instead of animating `width`/`top` (layout every frame), we measure the element before and
 * after a change and animate a *transform* from the old box to the new one.
 *
 * The keyframes are **sampled from the spring** (≈60 per second, easing `linear`) rather than
 * a single from/to pair, because the border-radius must be counter-scaled on every frame:
 * a 16 px corner on an element scaled 0.5× would render as 8 px. Each sample sets
 * `border-radius: r/sx px / r/sy px`, so corners stay true while the box morphs.
 */
import { springProgress, settleTime, type SpringConfig } from './spring.ts'

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export function measureBox(el: Element): Box {
  const r = el.getBoundingClientRect()
  return { x: r.left, y: r.top, width: r.width, height: r.height }
}

export function boxesEqual(a: Box, b: Box, tolerance = 0.5): boolean {
  return (
    Math.abs(a.x - b.x) <= tolerance &&
    Math.abs(a.y - b.y) <= tolerance &&
    Math.abs(a.width - b.width) <= tolerance &&
    Math.abs(a.height - b.height) <= tolerance
  )
}

export interface FlipOptions {
  spring: SpringConfig
  /** Corner radius (px) at the start and end; enables radius correction. */
  fromRadius?: number
  toRadius?: number
  /** Animate size (scale). Off = position only (e.g. text that must not stretch). */
  scale?: boolean
  /** Samples per second (default 60). */
  fps?: number
}

export interface FlipPlan {
  keyframes: Keyframe[]
  duration: number
}

/** Keyframes that move an element *currently laid out at `to`* so it starts visually at `from`. */
export function flipKeyframes(from: Box, to: Box, options: FlipOptions): FlipPlan {
  const { spring, fromRadius, toRadius, scale = true, fps = 60 } = options
  const duration = Math.max(1, Math.round(settleTime(spring) * 1000))
  const frames = Math.max(2, Math.ceil((duration / 1000) * fps))
  const sx0 = scale && to.width > 0 ? from.width / to.width : 1
  const sy0 = scale && to.height > 0 ? from.height / to.height : 1
  const dx0 = from.x - to.x
  const dy0 = from.y - to.y
  const radius = fromRadius !== undefined || toRadius !== undefined
  const keyframes: Keyframe[] = []
  for (let i = 0; i <= frames; i++) {
    const offset = i / frames
    const p = i === frames ? 1 : springProgress(spring, (offset * duration) / 1000)
    const sx = sx0 + (1 - sx0) * p
    const sy = sy0 + (1 - sy0) * p
    const kf: Keyframe = {
      offset,
      transformOrigin: '0 0',
      transform: `translate(${round(dx0 * (1 - p))}px, ${round(dy0 * (1 - p))}px) scale(${round(sx, 4)}, ${round(sy, 4)})`,
    }
    if (radius) {
      const r = (fromRadius ?? 0) + ((toRadius ?? 0) - (fromRadius ?? 0)) * p
      kf.borderRadius = `${round(r / Math.max(sx, 1e-3))}px / ${round(r / Math.max(sy, 1e-3))}px`
    }
    keyframes.push(kf)
  }
  return { keyframes, duration }
}

/** Run a FLIP on `el` from `from` to its current box. Returns the Animation (or null). */
const running = new WeakMap<HTMLElement, Animation>()

/**
 * Play a FLIP from `from` to the element's current box. A FLIP already running on the element is
 * cancelled *before* measuring, so `to` is the true layout box. `from` should be measured while
 * the old animation still ran, so it is the visual box and the new FLIP continues seamlessly.
 */
export function flip(el: HTMLElement, from: Box, options: FlipOptions & { to?: Box }): Animation | null {
  running.get(el)?.cancel()
  running.delete(el)
  const to = options.to ?? measureBox(el)
  if (boxesEqual(from, to) && options.fromRadius === options.toRadius) return null
  if (typeof el.animate !== 'function') return null
  const plan = flipKeyframes(from, to, options)
  const animation = el.animate(plan.keyframes, { duration: plan.duration, easing: 'linear' })
  running.set(el, animation)
  animation.onfinish = () => running.get(el) === animation && running.delete(el)
  return animation
}

function round(n: number, d = 2): number {
  const f = 10 ** d
  return Math.round(n * f) / f
}
