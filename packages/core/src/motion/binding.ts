/**
 * Declarative motion for one element — the engine behind `<WMotion>` / `v-motion` (and the
 * future React / Angular adapters). Framework-free.
 *
 * The element's target pose is a **stack of states**, later ones winning per channel:
 *
 *     base (animate ?? initial)  <  inView  <  hover  <  focus  <  press
 *
 * Whenever a state toggles, the controller springs to the new merged target from wherever it
 * is (interruptible, velocity-preserving). Channels that a state animated but the remaining
 * stack doesn't mention return to their neutral default (scale 1, x 0, opacity 1…).
 *
 * Timing: enter / animate / inView use `transition` (default `default-spatial`); hover, press
 * and focus use `gestureTransition` (default `fast-spatial`: small, quick, bouncy); exits use
 * a short emphasized-accelerate tween — leaving is always quicker than arriving.
 */
import { trackInteraction, type InteractionState } from '../dom/interaction.ts'
import { inViewThresholds, meetsInView } from '../dom/in-view.ts'
import { MotionController, type MotionControllerOptions, type MotionTransition } from './controller.ts'
import { mergePoses, poseDefaults, type Pose, type PoseKey } from './pose.ts'

export interface InViewOptions {
  /** Animate once and stop observing (default true). */
  once?: boolean
  /** Fraction of the element that must be visible (default 0.2). */
  amount?: number
  /** IntersectionObserver rootMargin, e.g. `'0px 0px -10% 0px'`. */
  margin?: string
}

export interface MotionOptions {
  /** Pose on mount before entering. `false` = start at the target (no enter animation). */
  initial?: Pose | false
  animate?: Pose
  hover?: Pose
  press?: Pose
  focus?: Pose
  inView?: Pose
  exit?: Pose
  transition?: MotionTransition
  gestureTransition?: MotionTransition
  exitTransition?: MotionTransition
  inViewOptions?: InViewOptions
}

export const defaultExitTransition: MotionTransition = { duration: 200, easing: 'emphasizedAccelerate' }

export interface MotionBinding {
  readonly controller: MotionController
  /** Run the enter animation (optionally delayed — used for staggering). */
  start(delay?: number): void
  update(options: MotionOptions): void
  exit(): Promise<boolean>
  destroy(): void
}

export function createMotionBinding(
  el: HTMLElement,
  initialOptions: MotionOptions,
  env: MotionControllerOptions & { autoStart?: boolean } = {},
): MotionBinding {
  let options = initialOptions
  const controller = new MotionController(el, env)
  const gestures: InteractionState & { inView: boolean } = { hover: false, press: false, focus: false, inView: false }
  let started = false
  let stopInteraction: (() => void) | null = null
  let observer: IntersectionObserver | null = null
  let gestureChange = false

  const target = (): Pose => {
    const base = options.animate ?? (options.initial || {})
    const merged = mergePoses(
      base,
      options.inView && gestures.inView ? options.inView : null,
      options.hover && gestures.hover ? options.hover : null,
      options.focus && gestures.focus ? options.focus : null,
      options.press && gestures.press ? options.press : null,
    )
    // Return channels touched by any state to neutral when no active state mentions them.
    for (const p of [options.hover, options.press, options.focus, options.inView, options.animate]) {
      if (!p) continue
      for (const k of Object.keys(p) as PoseKey[]) if (merged[k] === undefined) merged[k] = poseDefaults[k]
    }
    return merged
  }

  const run = (delay = 0) => {
    const t = gestureChange ? (options.gestureTransition ?? { spring: 'fast-spatial' }) : (options.transition ?? {})
    gestureChange = false
    void controller.animate(target(), delay ? { ...t, delay } : t)
  }

  const listen = () => {
    if ((options.hover || options.press || options.focus) && !stopInteraction) {
      stopInteraction = trackInteraction(el, (s) => {
        Object.assign(gestures, s)
        gestureChange = true
        if (started) run()
      })
    } else if (!(options.hover || options.press || options.focus) && stopInteraction) {
      stopInteraction()
      stopInteraction = null
    }
    if (options.inView && !observer && !gestures.inView) {
      if (typeof IntersectionObserver === 'undefined') {
        gestures.inView = true
        return
      }
      const io = options.inViewOptions ?? {}
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const visible = meetsInView(entry, io.amount ?? 0.2)
            if (visible === gestures.inView) continue
            if (!visible && io.once !== false) continue
            gestures.inView = visible
            if (visible && io.once !== false) {
              observer?.disconnect()
              observer = null
            }
            if (started) run()
          }
        },
        { threshold: inViewThresholds(el, io.amount ?? 0.2), rootMargin: io.margin ?? '0px' },
      )
      observer.observe(el)
    }
  }

  if (options.initial) controller.set(options.initial)
  else if (options.initial === false) controller.set(target())
  listen()

  const binding: MotionBinding = {
    controller,
    start(delay = 0) {
      if (started) return
      started = true
      if (options.initial === false) return
      run(delay)
    },
    update(next) {
      options = next
      listen()
      if (started) run()
    },
    exit() {
      stopInteraction?.()
      stopInteraction = null
      observer?.disconnect()
      observer = null
      if (!options.exit) return Promise.resolve(true)
      return controller.animate(options.exit, options.exitTransition ?? defaultExitTransition)
    },
    destroy() {
      stopInteraction?.()
      observer?.disconnect()
      controller.stop()
    },
  }
  if (env.autoStart !== false) binding.start()
  return binding
}
