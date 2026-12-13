import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  animateGlassOptics,
  createGrainTexture,
  createLensMap,
  energizeGlassOptics,
  GLASS_MAX_OUTWARD,
  GLASS_MIN_ZOOM,
  glassMaterialOptions,
  glassPresets,
  lensScale,
  mixGlassOptics,
  resolveGlassMaterial,
  resolveGlassSpec,
  CONCAVE_REACH,
  SADDLE_CONVEX,
  saddleAxes,
  sameGlassOptics,
  type GlassMaterial,
} from '../src/glass/material.ts'

const optics = (m: GlassMaterial | keyof typeof glassPresets) => resolveGlassMaterial(m).optics

describe('glass material settings', () => {
  it('a preset name, or settings on top of a preset (default regular); unknown values fall back to the preset’s', () => {
    expect(resolveGlassSpec()).toEqual(glassPresets.regular)
    expect(resolveGlassSpec('crystal')).toEqual(glassPresets.crystal)
    expect(resolveGlassSpec({ preset: 'clear', curvature: 'concave' })).toEqual({ ...glassPresets.clear, curvature: 'concave' })
    expect(resolveGlassSpec({ finish: 'matte' })).toEqual({ ...glassPresets.regular, finish: 'matte' })
    expect(resolveGlassSpec({ preset: 'nope' as never, frost: 'extreme' as never })).toEqual(glassPresets.regular)
  })

  it('every preset uses only values its settings offer', () => {
    for (const spec of Object.values(glassPresets)) {
      for (const [key, value] of Object.entries(spec)) expect((glassMaterialOptions as Record<string, readonly string[]>)[key]).toContain(value)
    }
  })

  it('curvature: convex bends in and magnifies, concave bends out and minifies, flat does neither', () => {
    const convex = optics({ curvature: 'convex' })
    const concave = optics({ curvature: 'concave' })
    const flat = optics({ curvature: 'flat' })
    expect(convex.bend).toBeGreaterThan(0)
    expect(convex.zoom).toBeGreaterThan(1)
    expect(concave.bend).toBeLessThan(0)
    expect(concave.zoom).toBeLessThan(1)
    expect([flat.bend, flat.zoom]).toEqual([0, 1])
  })

  it('thickness scales the lensing either way (Apple: thicker glass bends more)', () => {
    for (const curvature of ['convex', 'concave'] as const) {
      const [thin, regular, thick] = (['thin', 'regular', 'thick'] as const).map((thickness) => optics({ curvature, thickness }))
      expect(Math.abs(thin!.bend)).toBeLessThan(Math.abs(regular!.bend))
      expect(Math.abs(regular!.bend)).toBeLessThan(Math.abs(thick!.bend))
      expect(Math.abs(thin!.zoom - 1)).toBeLessThan(Math.abs(thick!.zoom - 1))
    }
    expect(optics({ thickness: 'regular' }).bend).toBe(1) // the system's bevel
  })

  it('frost orders the blur; finish trades the sheen and a sharp rim for grain and calmer colour', () => {
    const blurs = (['none', 'light', 'medium', 'heavy'] as const).map((frost) => optics({ frost }).blur)
    expect([...blurs].sort((a, b) => a - b)).toEqual(blurs)
    expect(blurs[0]).toBeGreaterThan(0)
    const [glossy, satin, matte] = (['glossy', 'satin', 'matte'] as const).map((finish) => optics({ finish }))
    expect(glossy!.sheen).toBeGreaterThan(satin!.sheen)
    expect(satin!.sheen).toBeGreaterThan(matte!.sheen)
    expect(matte!.sheen).toBe(0)
    expect(glossy!.grain).toBe(0)
    expect(matte!.grain).toBeGreaterThan(satin!.grain)
    expect(glossy!.rim).toBeGreaterThan(matte!.rim)
    expect(glossy!.saturate).toBeGreaterThan(matte!.saturate)
  })

  it('dispersion is a map amount: none builds a single map', () => {
    expect(resolveGlassMaterial({ dispersion: 'none' }).dispersion).toBe(0)
    expect(resolveGlassMaterial({ dispersion: 'subtle' }).dispersion).toBeLessThan(resolveGlassMaterial({ dispersion: 'prism' }).dispersion)
  })

  it('the published reach limits cover every material (WGlass pads its refraction layer with them)', () => {
    for (const thickness of glassMaterialOptions.thickness) {
      const o = optics({ curvature: 'concave', thickness })
      expect(-o.bend).toBeLessThanOrEqual(GLASS_MAX_OUTWARD + 1e-9)
      expect(o.zoom).toBeGreaterThanOrEqual(GLASS_MIN_ZOOM - 1e-9)
    }
  })
})

describe('glass optics in motion', () => {
  afterEach(() => vi.useRealTimers())

  it('energised glass lenses deeper (either way) and lights brighter, capped at full', () => {
    for (const curvature of ['convex', 'concave'] as const) {
      const base = optics({ curvature })
      const lit = energizeGlassOptics(base)
      expect(Math.abs(lit.bend)).toBeGreaterThan(Math.abs(base.bend))
      expect(Math.abs(lit.zoom - 1)).toBeGreaterThan(Math.abs(base.zoom - 1))
      expect(lit.blur).toBe(base.blur)
    }
    const lit = energizeGlassOptics(optics('regular'))
    expect(lit.rim).toBe(1)
    expect(lit.sheen).toBe(1)
    expect(energizeGlassOptics(optics('regular'), 0)).toEqual(optics('regular'))
  })

  it('mixes linearly; convex → concave passes through flat', () => {
    const a = optics({ curvature: 'convex' })
    const b = optics({ curvature: 'concave' })
    expect(mixGlassOptics(a, b, 0)).toEqual(a)
    expect(sameGlassOptics(mixGlassOptics(a, b, 1), b)).toBe(true)
    const t = a.bend / (a.bend - b.bend)
    expect(mixGlassOptics(a, b, t).bend).toBeCloseTo(0, 10)
  })

  it('animates frame by frame to the target, eases out, and can be stopped', () => {
    vi.useFakeTimers()
    const a = optics('clear')
    const b = optics('frosted')
    const seen: number[] = []
    let done = false
    animateGlassOptics(a, b, { duration: 400, onUpdate: (o) => seen.push(o.blur), onDone: () => (done = true) })
    vi.advanceTimersByTime(100)
    expect(done).toBe(false)
    const quarter = seen.at(-1)!
    // Emphasized decelerate: well past a quarter of the way after a quarter of the time.
    expect((quarter - a.blur) / (b.blur - a.blur)).toBeGreaterThan(0.5)
    vi.advanceTimersByTime(400)
    expect(done).toBe(true)
    expect(seen.at(-1)).toBe(b.blur)
    for (let i = 1; i < seen.length; i++) expect(seen[i]!).toBeGreaterThanOrEqual(seen[i - 1]!)

    const halted: number[] = []
    const stop = animateGlassOptics(a, b, { duration: 400, onUpdate: (o) => halted.push(o.blur) })
    vi.advanceTimersByTime(50)
    stop()
    const n = halted.length
    vi.advanceTimersByTime(500)
    expect(halted.length).toBe(n)
    expect(halted.at(-1)).toBeLessThan(b.blur)
  })

  it('duration 0 (reduced motion) or no change applies at once', () => {
    const seen: unknown[] = []
    let done = 0
    animateGlassOptics(optics('clear'), optics('crystal'), { duration: 0, onUpdate: (o) => seen.push(o), onDone: () => done++ })
    animateGlassOptics(optics('clear'), optics('clear'), { onUpdate: (o) => seen.push(o), onDone: () => done++ })
    expect(seen).toEqual([optics('crystal'), optics('clear')])
    expect(done).toBe(2)
  })
})

describe('lens map and grain', () => {
  it('the lens map is a linear ramp about the centre, with one slope on both axes (a uniform zoom)', () => {
    const m = createLensMap({ width: 200, height: 100 })
    expect(m.extent).toBe(200)
    const px = (x: number, y: number) => [m.data[(y * 200 + x) * 4]!, m.data[(y * 200 + x) * 4 + 1]!]
    expect(px(100, 50)[0]).toBeCloseTo(128, -0.5)
    expect(px(100, 50)[1]).toBeCloseTo(128, -0.5)
    const slopeX = (px(150, 50)[0]! - px(50, 50)[0]!) / 100
    const slopeY = (px(100, 90)[1]! - px(100, 10)[1]!) / 80
    expect(slopeX).toBeCloseTo(slopeY, 1)
    expect(px(0, 0)[0]).toBeGreaterThan(0)
    expect(px(199, 99)[0]).toBeGreaterThan(250) // the longer side spans the channel
    expect(m.data[3]).toBe(255)
  })

  it('a saddle lens map keeps the slope along its convex axis (gentler: an inward bend duplicates glyphs near the rim) and reverses and shortens across (CONCAVE_REACH)', () => {
    // Pinned numbers, not the imported consts: a gain change (the §25 sweep) must fail here.
    expect(SADDLE_CONVEX).toBe(0.75)
    expect(CONCAVE_REACH).toBe(0.85)
    expect(saddleAxes('x')).toEqual([0.75, -0.85])
    expect(saddleAxes('y')).toEqual([-0.85, 0.75])
    const plain = createLensMap({ width: 200, height: 100 })
    expect(createLensMap({ width: 200, height: 100, axes: [1, 1] }).data).toEqual(plain.data) // default unchanged
    for (const convex of ['x', 'y'] as const) {
      const m = createLensMap({ width: 200, height: 100, axes: saddleAxes(convex) })
      expect(m.extent).toBe(200)
      const at = (d: Uint8ClampedArray, x: number, y: number, c: number) => d[(y * 200 + x) * 4 + c]!
      const slope = (d: Uint8ClampedArray, c: 0 | 1) => (c === 0 ? at(d, 150, 50, 0) - at(d, 50, 50, 0) : at(d, 100, 90, 1) - at(d, 100, 10, 1))
      const [ax, ay] = convex === 'x' ? [0.75, -0.85] : [-0.85, 0.75]
      expect(slope(m.data, 0) / slope(plain.data, 0)).toBeCloseTo(ax, 1)
      expect(slope(m.data, 1) / slope(plain.data, 1)).toBeCloseTo(ay, 1)
      expect(at(m.data, 100, 50, 0)).toBeCloseTo(128, -0.5) // still centred
      expect(at(m.data, 100, 50, 1)).toBeCloseTo(128, -0.5)
    }
  })

  it('lensScale: negative (toward the centre) to magnify, positive to minify, 0 at zoom 1', () => {
    expect(lensScale(200, 1)).toBe(0)
    expect(lensScale(200, 1.05)).toBeLessThan(0)
    expect(lensScale(200, 0.95)).toBeGreaterThan(0)
    // A point at the edge (100 px from the centre) shows the backdrop at 100 / zoom.
    expect(100 + lensScale(200, 1.25) * 0.5).toBeCloseTo(100 / 1.25, 6)
  })

  it('the grain is deterministic, faint and mostly light', () => {
    const a = createGrainTexture(32)
    expect(a).toEqual(createGrainTexture(32))
    expect(a).not.toEqual(createGrainTexture(32, 99))
    let max = 0
    for (let i = 3; i < a.length; i += 4) max = Math.max(max, a[i]!)
    expect(max).toBeLessThanOrEqual(Math.round(0.16 * 255))
    expect(max).toBeGreaterThan(0)
  })
})
