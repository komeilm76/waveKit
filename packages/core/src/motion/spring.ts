/**
 * Spring physics for WaveKit.
 *
 * A spring is a damped harmonic oscillator:   m·x'' + c·x' + k·(x − target) = 0
 *
 *  - stiffness (k)  — how hard the spring pulls toward the target (higher = faster)
 *  - damping   (c)  — friction that removes energy (higher = less bounce)
 *  - mass      (m)  — inertia (higher = slower, heavier)
 *  - velocity  (v0) — initial velocity, lets a spring *continue* a gesture or an
 *                     interrupted animation instead of restarting from rest.
 *
 * Everything here is solved analytically (closed-form), so results are exact,
 * frame-rate independent and identical across devices — the same model used by
 * Material 3 Expressive (Jetpack Compose), Motion (Framer Motion), and SwiftUI.
 */
import { round } from '../utils/math.ts'

export interface SpringConfig {
  /** Spring constant k. Typical UI range 100 – 4000. */
  stiffness: number
  /** Damping coefficient c (NOT the ratio). Use {@link fromDampingRatio} to work in ratios. */
  damping: number
  /** Mass m. Defaults to 1. */
  mass?: number
  /** Initial velocity in "progress units per second" for normalised (0 → 1) springs. */
  velocity?: number
}

export interface SpringState {
  /** Displacement from the target (position − target). */
  displacement: number
  /** Velocity (d position / dt), units per second. */
  velocity: number
}

/** Natural angular frequency ω₀ = √(k/m). */
export function naturalFrequency(config: SpringConfig): number {
  return Math.sqrt(config.stiffness / (config.mass ?? 1))
}

/** Damping ratio ζ = c / (2·√(k·m)). ζ < 1 bounces, ζ = 1 is critical, ζ > 1 is sluggish. */
export function dampingRatio(config: SpringConfig): number {
  return config.damping / (2 * Math.sqrt(config.stiffness * (config.mass ?? 1)))
}

/** Build a spring from a damping *ratio* (how Material 3 & Compose specify springs). */
export function fromDampingRatio(ratio: number, stiffness: number, mass = 1): SpringConfig {
  return { stiffness, mass, damping: 2 * ratio * Math.sqrt(stiffness * mass) }
}

/**
 * Build a spring from designer-friendly values (the model used by SwiftUI & Motion's
 * `visualDuration` + `bounce`).
 *
 * @param duration perceptual duration in **seconds** (time to visually arrive)
 * @param bounce   -1 … 1. 0 = no overshoot (critically damped), 0.3 = lively, 0.6 = bouncy.
 *                 Negative values produce over-damped, "heavy" motion.
 */
export function fromBounce({ duration, bounce = 0, mass = 1 }: { duration: number; bounce?: number; mass?: number }): SpringConfig {
  const d = Math.max(0.01, duration)
  const b = Math.max(-0.99, Math.min(0.99, bounce))
  const stiffness = ((2 * Math.PI) / d) ** 2 * mass
  const damping = b >= 0 ? ((1 - b) * 4 * Math.PI * mass) / d : (4 * Math.PI * mass) / (d * (1 + b))
  return { stiffness, damping, mass }
}

/**
 * Advance a spring analytically by `dt` seconds from an arbitrary state.
 * Exact for any `dt`, so it is stable even on dropped frames or 240 Hz displays.
 */
export function stepSpring(config: SpringConfig, state: SpringState, dt: number): SpringState {
  const w0 = naturalFrequency(config)
  const zeta = dampingRatio(config)
  const y0 = state.displacement
  const v0 = state.velocity

  if (zeta < 1) {
    // Under-damped: oscillates while decaying.
    const a = zeta * w0
    const wd = w0 * Math.sqrt(1 - zeta * zeta)
    const A = y0
    const B = (v0 + a * y0) / wd
    const e = Math.exp(-a * dt)
    const cos = Math.cos(wd * dt)
    const sin = Math.sin(wd * dt)
    return {
      displacement: e * (A * cos + B * sin),
      velocity: e * ((B * wd - a * A) * cos - (A * wd + a * B) * sin),
    }
  }

  if (zeta === 1) {
    // Critically damped: fastest arrival without overshoot.
    const A = y0
    const B = v0 + w0 * y0
    const e = Math.exp(-w0 * dt)
    return {
      displacement: e * (A + B * dt),
      velocity: e * (B - w0 * (A + B * dt)),
    }
  }

  // Over-damped: two real exponential decays.
  const s = Math.sqrt(zeta * zeta - 1)
  const r1 = -w0 * (zeta - s)
  const r2 = -w0 * (zeta + s)
  const C2 = (v0 - r1 * y0) / (r2 - r1)
  const C1 = y0 - C2
  const e1 = Math.exp(r1 * dt)
  const e2 = Math.exp(r2 * dt)
  return {
    displacement: C1 * e1 + C2 * e2,
    velocity: r1 * C1 * e1 + r2 * C2 * e2,
  }
}

/**
 * Normalised spring curve: returns progress (0 → 1, may overshoot 1) at time `t` seconds,
 * for a spring travelling from 0 to 1 with the config's initial velocity.
 */
export function springProgress(config: SpringConfig, t: number): number {
  const { displacement } = stepSpring(config, { displacement: -1, velocity: config.velocity ?? 0 }, t)
  return 1 + displacement
}

export interface SettleOptions {
  /** Distance from target considered "at rest". Default 0.001 (0.1 % of travel). */
  restDelta?: number
  /** Speed considered "at rest". Default 0.01 progress/s. */
  restSpeed?: number
  /** Hard upper bound in seconds. Default 10. */
  maxDuration?: number
}

/** Time in seconds until the normalised spring settles (stays within rest thresholds). */
export function settleTime(config: SpringConfig, options: SettleOptions = {}): number {
  const { restDelta = 0.001, restSpeed = 0.01, maxDuration = 10 } = options
  const dt = 1 / 240
  let lastActive = 0
  let state: SpringState = { displacement: -1, velocity: config.velocity ?? 0 }
  for (let t = dt; t <= maxDuration; t += dt) {
    state = stepSpring(config, state, dt)
    if (Math.abs(state.displacement) > restDelta || Math.abs(state.velocity) > restSpeed) lastActive = t
    // Over a full extra second of rest means we have definitely settled.
    if (t - lastActive > 1) break
  }
  return Math.min(maxDuration, lastActive + dt)
}

interface Point {
  t: number
  v: number
}

/** Ramer–Douglas–Peucker simplification — keeps the curve within `epsilon` using far fewer points. */
function simplify(points: Point[], epsilon: number): Point[] {
  if (points.length < 3) return points
  const first = points[0]!
  const last = points[points.length - 1]!
  let maxDist = 0
  let index = 0
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]!
    // Vertical distance to the chord is the right metric for an easing curve.
    const chordV = first.v + ((last.v - first.v) * (p.t - first.t)) / (last.t - first.t)
    const dist = Math.abs(p.v - chordV)
    if (dist > maxDist) {
      maxDist = dist
      index = i
    }
  }
  if (maxDist <= epsilon) return [first, last]
  const left = simplify(points.slice(0, index + 1), epsilon)
  const right = simplify(points.slice(index), epsilon)
  return [...left.slice(0, -1), ...right]
}

export interface SpringEasing {
  /** A CSS `linear()` easing function that reproduces the spring exactly (within tolerance). */
  easing: string
  /** Duration in milliseconds to pair with `easing`. */
  duration: number
  /** Number of stops in the generated `linear()` function. */
  points: number
}

/**
 * Convert a spring into a pure-CSS easing using the `linear()` timing function.
 *
 * This is how WaveKit ships physically-based motion with **zero runtime JavaScript**:
 * transitions and keyframes stay on the compositor thread, yet feel like springs.
 */
export function springToCss(config: SpringConfig, options: SettleOptions & { tolerance?: number } = {}): SpringEasing {
  const { tolerance = 0.002 } = options
  const duration = settleTime(config, options)
  const samples = Math.max(30, Math.ceil(duration * 120))
  const raw: Point[] = []
  for (let i = 0; i <= samples; i++) {
    const t = i / samples
    raw.push({ t, v: i === samples ? 1 : springProgress(config, t * duration) })
  }
  const pts = simplify(raw, tolerance)
  const stops = pts.map((p, i) => {
    const v = round(p.v, 4)
    if (i === 0 || i === pts.length - 1) return `${v}`
    return `${v} ${round(p.t * 100, 2)}%`
  })
  return { easing: `linear(${stops.join(', ')})`, duration: Math.round(duration * 1000), points: pts.length }
}

/**
 * Stateful spring for interactive values (drag, follow-pointer, retargeting).
 * Retargeting keeps the current velocity, so motion never "jumps" when the goal changes.
 */
export class SpringSimulation {
  position: number
  velocity: number
  target: number
  config: SpringConfig
  restDelta: number
  restSpeed: number

  constructor(config: SpringConfig, initial = 0, options: { restDelta?: number; restSpeed?: number } = {}) {
    this.config = config
    this.position = initial
    this.target = initial
    this.velocity = config.velocity ?? 0
    this.restDelta = options.restDelta ?? 0.01
    this.restSpeed = options.restSpeed ?? 0.01
  }

  /** Change the goal. Velocity is preserved for a natural, interruptible feel. */
  setTarget(target: number): void {
    this.target = target
  }

  /** Teleport without animation (e.g. reduced motion). */
  jumpTo(value: number): void {
    this.position = value
    this.target = value
    this.velocity = 0
  }

  /** Advance by `dt` seconds. Returns `true` while still moving. */
  step(dt: number): boolean {
    const next = stepSpring(this.config, { displacement: this.position - this.target, velocity: this.velocity }, dt)
    this.position = this.target + next.displacement
    this.velocity = next.velocity
    if (this.isAtRest()) {
      this.position = this.target
      this.velocity = 0
      return false
    }
    return true
  }

  isAtRest(): boolean {
    return Math.abs(this.position - this.target) < this.restDelta && Math.abs(this.velocity) < this.restSpeed
  }
}
