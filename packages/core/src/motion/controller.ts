/**
 * MotionController — interruptible spring animations on the compositor.
 *
 * How it works
 * ------------
 * Each animation runs as a Web Animation (WAAPI) whose easing is the spring itself, encoded
 * as CSS `linear()` by {@link springToCss}. That keeps the work off the main thread, so
 * motion stays smooth while JavaScript is busy (hydration, data parsing…).
 *
 * The controller also keeps the *maths* of every running animation (start pose, target,
 * spring, start time). When a new target arrives mid-flight — a hover ends during the
 * hover-in, a press is released early — it samples the analytic spring to get the exact
 * current pose **and velocity**, cancels the old animation and starts a new spring from
 * there *carrying the velocity*. Nothing jumps, nothing restarts from rest: this is what makes
 * gestures feel physical.
 *
 * Spatial channels (transform, radius) and effect channels (opacity, blur) run as two
 * separate animations with their own springs, as Material 3 prescribes.
 *
 * Reduced motion: spatial changes apply instantly; effects still cross-fade briefly, so state
 * changes remain perceivable (degrade, don't delete).
 */
import { cssEasing, parseEasing } from './easing.ts'
import {
  effectKeys,
  mixPose,
  pickPose,
  poseDefaults,
  poseToStyle,
  poseWeights,
  spatialKeys,
  type Pose,
  type PoseKey,
} from './pose.ts'
import { springProgress, springToCss, type SpringConfig } from './spring.ts'
import { getSpring, type MotionScheme, type SpringTokenName } from './tokens.ts'

export interface MotionTransition {
  /** Spring token or config for spatial channels (default `default-spatial`). */
  spring?: SpringTokenName | SpringConfig
  /** Spring for effect channels (default: the matching `*-effects` token). */
  effectsSpring?: SpringTokenName | SpringConfig
  /** Use a tween instead of a spring: duration in ms (+ `easing`). Good for exits. */
  duration?: number
  easing?: string
  /** ms */
  delay?: number
}

export interface MotionControllerOptions {
  scheme?: () => MotionScheme
  reducedMotion?: () => boolean
}

interface Track {
  from: Pose
  to: Pose
  start: number
  delay: number
  duration: number
  spring: SpringConfig | null
  ease: ((t: number) => number) | null
  animation: Animation | null
  settle: (finished: boolean) => void
}

type Group = 'spatial' | 'effects'
const groupKeys: Record<Group, PoseKey[]> = { spatial: spatialKeys, effects: effectKeys }

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

export class MotionController {
  readonly el: HTMLElement
  private current: Pose = {}
  private tracks: Partial<Record<Group, Track>> = {}
  private options: MotionControllerOptions

  constructor(el: HTMLElement, options: MotionControllerOptions = {}) {
    this.el = el
    this.options = options
  }

  /** Pose currently on screen (sampled from running animations). */
  get pose(): Pose {
    const t = now()
    let out = { ...this.current }
    for (const g of ['spatial', 'effects'] as Group[]) {
      const track = this.tracks[g]
      if (track) out = { ...out, ...this.sample(track, t).pose }
    }
    return out
  }

  get isAnimating(): boolean {
    return Boolean(this.tracks.spatial || this.tracks.effects)
  }

  /** Apply a pose instantly (stops running animations on those channels). */
  set(pose: Pose): void {
    for (const g of ['spatial', 'effects'] as Group[]) {
      const part = pickPose(pose, groupKeys[g])
      if (Object.keys(part).length) this.stopGroup(g, false)
    }
    this.current = { ...this.current, ...pose }
    this.write(pose)
  }

  /**
   * Animate to `target`. Resolves `true` when every channel arrived, `false` if interrupted.
   */
  animate(target: Pose, transition: MotionTransition = {}): Promise<boolean> {
    const reduced = this.options.reducedMotion?.() ?? false
    const promises: Array<Promise<boolean>> = []
    for (const g of ['spatial', 'effects'] as Group[]) {
      const to = pickPose(target, groupKeys[g])
      if (!Object.keys(to).length) continue
      if (reduced && g === 'spatial') {
        this.set(to)
        continue
      }
      promises.push(this.start(g, to, reduced ? { duration: 150, easing: 'linear', delay: transition.delay } : transition))
    }
    return Promise.all(promises).then((r) => r.every(Boolean))
  }

  /** Stop all animations where they are. */
  stop(): void {
    this.stopGroup('spatial', true)
    this.stopGroup('effects', true)
  }

  private resolveSpring(g: Group, transition: MotionTransition): SpringConfig {
    const scheme = this.options.scheme?.() ?? 'expressive'
    const spec = g === 'spatial' ? transition.spring : transition.effectsSpring
    if (typeof spec === 'object') return spec
    if (spec) return getSpring(spec, scheme)
    if (g === 'effects' && typeof transition.spring === 'string') {
      return getSpring(transition.spring.replace('spatial', 'effects') as SpringTokenName, scheme)
    }
    return getSpring(g === 'spatial' ? 'default-spatial' : 'default-effects', scheme)
  }

  private sample(track: Track, t: number): { pose: Pose; velocity: number } {
    const elapsed = t - track.start - track.delay
    if (elapsed <= 0) return { pose: { ...track.from }, velocity: 0 }
    const progressAt = (ms: number): number => {
      if (track.spring) return springProgress(track.spring, ms / 1000)
      return track.ease!(Math.min(1, ms / Math.max(1, track.duration)))
    }
    if (elapsed >= track.duration) return { pose: { ...track.to }, velocity: 0 }
    const p = progressAt(elapsed)
    const lo = Math.max(0, elapsed - 4)
    const hi = elapsed + 4
    const velocity = ((progressAt(hi) - progressAt(lo)) / (hi - lo)) * 1000 // progress / s
    return { pose: mixPose(track.from, track.to, p), velocity }
  }

  private start(g: Group, to: Pose, transition: MotionTransition): Promise<boolean> {
    const t = now()
    const keys = Object.keys(to) as PoseKey[]
    // Where are we now, and how fast are we moving (in pose units / s)?
    const running = this.tracks[g]
    let from: Pose = {}
    const velocityVec: Partial<Record<PoseKey, number>> = {}
    if (running) {
      const s = this.sample(running, t)
      for (const k of Object.keys(running.to) as PoseKey[]) {
        const a = running.from[k] ?? poseDefaults[k]
        velocityVec[k] = s.velocity * (running.to[k]! - a)
      }
      this.current = { ...this.current, ...s.pose }
      this.stopGroup(g, false, false)
    }
    for (const k of keys) from[k] = this.current[k] ?? this.readInitial(k)
    from = { ...from }

    // Project the carried velocity onto the new direction → normalised initial velocity.
    let dot = 0
    let len = 0
    for (const k of keys) {
      const w = poseWeights[k]
      const d = (to[k]! - from[k]!) * w
      dot += (velocityVec[k] ?? 0) * w * d
      len += d * d
    }
    const v0 = len > 1e-9 ? dot / len : 0

    const useTween = transition.duration !== undefined && !transition.spring
    const spring = useTween ? null : { ...this.resolveSpring(g, transition), velocity: v0 }
    const css = spring ? springToCss(spring) : null
    const duration = css ? css.duration : transition.duration!
    const delay = transition.delay ?? 0
    const unchanged = keys.every((k) => Math.abs(to[k]! - from[k]!) < 1e-6)

    return new Promise<boolean>((resolve) => {
      const track: Track = {
        from,
        to,
        start: t,
        delay,
        duration,
        spring,
        ease: spring ? null : parseEasing(transition.easing ?? 'cubic-bezier(0.2, 0, 0, 1)'),
        animation: null,
        settle: resolve,
      }
      if (unchanged || duration <= 0 || typeof this.el.animate !== 'function') {
        this.current = { ...this.current, ...to }
        this.write(to)
        resolve(true)
        return
      }
      this.tracks[g] = track
      // Keep untouched channels of this group in the keyframes so the transform stays whole.
      const base = pickPose(this.current, groupKeys[g])
      const anim = this.el.animate(
        [poseToStyle({ ...base, ...from }), poseToStyle({ ...base, ...to })],
        { duration, delay, easing: css ? css.easing : cssEasing(transition.easing ?? 'cubic-bezier(0.2, 0, 0, 1)'), fill: 'both' },
      )
      track.animation = anim
      anim.onfinish = () => {
        if (this.tracks[g] !== track) return
        this.current = { ...this.current, ...to }
        this.write({ ...base, ...to })
        anim.cancel()
        delete this.tracks[g]
        resolve(true)
      }
    })
  }

  private stopGroup(g: Group, commit: boolean, write = true): void {
    const track = this.tracks[g]
    if (!track) return
    if (commit) {
      const s = this.sample(track, now())
      this.current = { ...this.current, ...s.pose }
    }
    if (write) this.write(pickPose(this.current, groupKeys[g]))
    track.animation?.cancel()
    delete this.tracks[g]
    track.settle(false)
  }

  private readInitial(k: PoseKey): number {
    if (k === 'opacity' && typeof getComputedStyle === 'function') {
      const o = parseFloat(getComputedStyle(this.el).opacity)
      if (Number.isFinite(o)) return o
    }
    return poseDefaults[k]
  }

  private write(pose: Pose): void {
    const full = { ...pickPose(this.current, Object.keys(pose).some((k) => spatialKeys.includes(k as PoseKey)) ? spatialKeys : []), ...pose }
    const style = poseToStyle(full)
    for (const [prop, value] of Object.entries(style)) this.el.style.setProperty(kebab(prop), value)
  }
}

function kebab(s: string): string {
  return s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)
}
