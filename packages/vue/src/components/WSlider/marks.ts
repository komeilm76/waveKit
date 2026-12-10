/** A slider stop: a value, optionally with a visible label. */
export type SliderMark = number | { value: number; label?: string }

export interface NormalizedMark {
  value: number
  label?: string
  /** Position along the track, 0–100. */
  percent: number
}

/** Marks inside [min, max], sorted, de-duplicated, with their track position. */
export function normalizeMarks(marks: SliderMark[] | undefined, min: number, max: number): NormalizedMark[] {
  if (!marks?.length) return []
  const span = Math.max(max - min, Number.EPSILON)
  const seen = new Set<number>()
  const out: NormalizedMark[] = []
  for (const m of marks) {
    const value = typeof m === 'number' ? m : m.value
    if (!Number.isFinite(value) || value < min || value > max || seen.has(value)) continue
    seen.add(value)
    const label = typeof m === 'number' ? undefined : m.label || undefined
    out.push({ value, label, percent: ((value - min) / span) * 100 })
  }
  return out.sort((a, b) => a.value - b.value)
}
