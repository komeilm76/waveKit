/**
 * Poses — the animatable vocabulary shared by every WaveKit adapter.
 *
 * Transform channels are composed in a fixed, predictable order
 * (`perspective → translate → rotate → skew → scale`), so `{ x, rotate, scale }` always means
 * the same thing regardless of key order — unlike hand-written transform strings.
 *
 * Channels are split into two motion *types* (Material 3): **spatial** (position, size,
 * rotation, corner radius — may overshoot) and **effects** (opacity, blur — never overshoot).
 */
export interface Pose {
  /** px */ x?: number
  /** px */ y?: number
  /** px */ z?: number
  scale?: number
  scaleX?: number
  scaleY?: number
  /** deg */ rotate?: number
  /** deg */ rotateX?: number
  /** deg */ rotateY?: number
  /** deg */ skewX?: number
  /** deg */ skewY?: number
  /** px, applied as a `perspective()` transform function (needed for rotateX/Y depth). */
  perspective?: number
  /** px */ borderRadius?: number
  opacity?: number
  /** px of `filter: blur()` */ blur?: number
}
export type PoseKey = keyof Pose
export type ResolvedPose = Required<Pose>

export const poseDefaults: ResolvedPose = {
  x: 0,
  y: 0,
  z: 0,
  scale: 1,
  scaleX: 1,
  scaleY: 1,
  rotate: 0,
  rotateX: 0,
  rotateY: 0,
  skewX: 0,
  skewY: 0,
  perspective: 0,
  borderRadius: 0,
  opacity: 1,
  blur: 0,
}
export const poseKeys = Object.keys(poseDefaults) as PoseKey[]
export const effectKeys: PoseKey[] = ['opacity', 'blur']
export const spatialKeys: PoseKey[] = poseKeys.filter((k) => !effectKeys.includes(k))
const transformKeys: PoseKey[] = spatialKeys.filter((k) => k !== 'borderRadius')

/** Units used to compare channel magnitudes (1 unit of scale ≈ 100 px of travel, etc.). */
export const poseWeights: Record<PoseKey, number> = {
  x: 1, y: 1, z: 1, scale: 100, scaleX: 100, scaleY: 100, rotate: 1, rotateX: 1, rotateY: 1,
  skewX: 1, skewY: 1, perspective: 0.01, borderRadius: 1, opacity: 100, blur: 4,
}

export function transformString(p: Pose): string {
  const v = (k: PoseKey) => p[k] ?? poseDefaults[k]
  const parts: string[] = []
  if (v('perspective')) parts.push(`perspective(${v('perspective')}px)`)
  if (v('x') || v('y') || v('z')) parts.push(`translate3d(${v('x')}px, ${v('y')}px, ${v('z')}px)`)
  if (v('rotate')) parts.push(`rotate(${v('rotate')}deg)`)
  if (v('rotateX')) parts.push(`rotateX(${v('rotateX')}deg)`)
  if (v('rotateY')) parts.push(`rotateY(${v('rotateY')}deg)`)
  if (v('skewX') || v('skewY')) parts.push(`skew(${v('skewX')}deg, ${v('skewY')}deg)`)
  const sx = v('scale') * v('scaleX')
  const sy = v('scale') * v('scaleY')
  if (sx !== 1 || sy !== 1) parts.push(sx === sy ? `scale(${sx})` : `scale(${sx}, ${sy})`)
  return parts.length ? parts.join(' ') : 'none'
}

/** CSS declarations for the channels present in `p` (only those — so CSS keeps the rest). */
export function poseToStyle(p: Pose): Record<string, string> {
  const out: Record<string, string> = {}
  if (transformKeys.some((k) => p[k] !== undefined)) out.transform = transformString(p)
  if (p.opacity !== undefined) out.opacity = String(p.opacity)
  if (p.blur !== undefined) out.filter = p.blur ? `blur(${p.blur}px)` : 'none'
  if (p.borderRadius !== undefined) out.borderRadius = `${p.borderRadius}px`
  return out
}

export function pickPose(p: Pose, keys: readonly PoseKey[]): Pose {
  const out: Pose = {}
  for (const k of keys) if (p[k] !== undefined) out[k] = p[k]
  return out
}

/** Interpolate the channels of `to`; channels missing in `from` start at their default. */
export function mixPose(from: Pose, to: Pose, t: number): Pose {
  const out: Pose = {}
  for (const k of Object.keys(to) as PoseKey[]) {
    const a = from[k] ?? poseDefaults[k]
    const b = to[k]!
    out[k] = a + (b - a) * t
  }
  return out
}

/** Merge poses left → right (later wins), ignoring `undefined` channels. */
export function mergePoses(...poses: Array<Pose | false | null | undefined>): Pose {
  const out: Pose = {}
  for (const p of poses) if (p) for (const k of Object.keys(p) as PoseKey[]) if (p[k] !== undefined) out[k] = p[k]
  return out
}
