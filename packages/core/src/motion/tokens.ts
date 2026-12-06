/**
 * Motion tokens.
 *
 * WaveKit adopts the structure of the Material 3 Expressive *motion physics system*:
 *
 *   scheme (expressive | standard) × speed (fast | default | slow) × type (spatial | effects)
 *
 *  - **spatial** springs move things (x/y, size, rotation, corner radius) and may overshoot.
 *  - **effects** springs change colour / opacity and never overshoot (damping ratio 1).
 *  - **fast** for small elements (switch, button), **default** for partial-screen surfaces
 *    (sheets, menus), **slow** for full-screen transitions.
 *
 * Values are expressed as (damping ratio, stiffness) — identical to Jetpack Compose's
 * `MotionScheme` — and converted to physical springs by {@link fromDampingRatio}.
 */
import { fromDampingRatio, springToCss, type SpringConfig } from './spring.ts'

export type MotionScheme = 'expressive' | 'standard'
export type MotionSpeed = 'fast' | 'default' | 'slow'
export type MotionType = 'spatial' | 'effects'
export type SpringTokenName = `${MotionSpeed}-${MotionType}`

type SchemeTable = Record<SpringTokenName, { ratio: number; stiffness: number }>

export const springSchemes: Record<MotionScheme, SchemeTable> = {
  expressive: {
    'fast-spatial': { ratio: 0.6, stiffness: 800 },
    'default-spatial': { ratio: 0.8, stiffness: 380 },
    'slow-spatial': { ratio: 0.8, stiffness: 200 },
    'fast-effects': { ratio: 1, stiffness: 3800 },
    'default-effects': { ratio: 1, stiffness: 1600 },
    'slow-effects': { ratio: 1, stiffness: 800 },
  },
  standard: {
    'fast-spatial': { ratio: 0.9, stiffness: 1400 },
    'default-spatial': { ratio: 0.9, stiffness: 700 },
    'slow-spatial': { ratio: 0.9, stiffness: 300 },
    'fast-effects': { ratio: 1, stiffness: 3800 },
    'default-effects': { ratio: 1, stiffness: 1600 },
    'slow-effects': { ratio: 1, stiffness: 800 },
  },
}

export const springTokenNames: SpringTokenName[] = [
  'fast-spatial',
  'default-spatial',
  'slow-spatial',
  'fast-effects',
  'default-effects',
  'slow-effects',
]

/** Resolve a spring token to a physical spring config. */
export function getSpring(name: SpringTokenName, scheme: MotionScheme = 'expressive'): SpringConfig {
  const t = springSchemes[scheme][name]
  return fromDampingRatio(t.ratio, t.stiffness)
}

/**
 * Classic cubic-bezier easings (Material 3 easing & duration set). Still the right tool
 * for looping/indeterminate animations and for exits, where springs add no value.
 */
export const easings = {
  linear: 'linear',
  standard: 'cubic-bezier(0.2, 0, 0, 1)',
  standardDecelerate: 'cubic-bezier(0, 0, 0, 1)',
  standardAccelerate: 'cubic-bezier(0.3, 0, 1, 1)',
  emphasized: 'cubic-bezier(0.2, 0, 0, 1)',
  emphasizedDecelerate: 'cubic-bezier(0.05, 0.7, 0.1, 1)',
  emphasizedAccelerate: 'cubic-bezier(0.3, 0, 0.8, 0.15)',
  /** "Back out" — a tiny anticipation-free overshoot (great for pop-ins). */
  overshoot: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
} as const

export type EasingName = keyof typeof easings

/** Duration scale in milliseconds. Short for micro-interactions, long for large surfaces. */
export const durations = {
  instant: 0,
  short1: 50,
  short2: 100,
  short3: 150,
  short4: 200,
  medium1: 250,
  medium2: 300,
  medium3: 350,
  medium4: 400,
  long1: 450,
  long2: 500,
  long3: 550,
  long4: 600,
  extraLong1: 700,
  extraLong2: 800,
  extraLong3: 900,
  extraLong4: 1000,
} as const

export type DurationName = keyof typeof durations

/**
 * Generate CSS custom properties for a motion scheme.
 *
 * Every spring becomes two variables:
 *   --wk-spring-<speed>-<type>            → linear(...) easing
 *   --wk-spring-<speed>-<type>-duration   → settle duration
 */
export function motionCssVars(scheme: MotionScheme = 'expressive'): Record<string, string> {
  const vars: Record<string, string> = {}
  for (const name of springTokenNames) {
    const { easing, duration } = springToCss(getSpring(name, scheme))
    vars[`--wk-spring-${name}`] = easing
    vars[`--wk-spring-${name}-duration`] = `${duration}ms`
  }
  for (const [key, value] of Object.entries(easings)) {
    vars[`--wk-ease-${kebab(key)}`] = value
  }
  for (const [key, value] of Object.entries(durations)) {
    vars[`--wk-duration-${kebab(key)}`] = `${value}ms`
  }
  return vars
}

function kebab(s: string): string {
  return s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
}
