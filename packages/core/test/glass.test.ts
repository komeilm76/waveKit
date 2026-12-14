import { describe, expect, it } from 'vitest'
import {
  createDispersionMaps,
  createDisplacementMap,
  createEdgeMask,
  createRimLightMap,
  bevelBand,
  createSpecularMap,
  refractionProfile,
  roundedRectBorder,
  surfaceFunctions,
  systemProfile,
} from '../src/glass/displacement.ts'
import { axesContract, CONCAVE_REACH, createLensMap, lensScale, saddleAxes, saddleAxesOutward, SADDLE_ACROSS, SADDLE_CONVEX, SADDLE_CORNER_OUTWARD } from '../src/glass/material.ts'

describe('surface functions', () => {
  it('convex surfaces rise from 0 at the edge to 1 at the end of the bezel', () => {
    for (const name of ['convex-circle', 'convex-squircle'] as const) {
      const f = surfaceFunctions[name]
      expect(f(0)).toBeCloseTo(0, 6)
      expect(f(1)).toBeCloseTo(1, 6)
      expect(f(0.5)).toBeGreaterThan(0.5)
    }
  })
  it('concave is the complement of convex squircle', () => {
    expect(surfaceFunctions.concave(0.3)).toBeCloseTo(1 - surfaceFunctions['convex-squircle'](0.3), 10)
  })
})

describe('refraction profile (Snell’s law)', () => {
  it('convex glass pushes rays toward the centre (positive displacement)', () => {
    const p = refractionProfile({ surface: 'convex-squircle', bezel: 20, thickness: 20 })
    expect(p.magnitudes).toHaveLength(127)
    expect(p.maxDisplacement).toBeGreaterThan(0)
    expect(p.magnitudes.slice(5, 100).every((m) => m >= 0)).toBe(true)
  })
  it('concave glass pushes rays outward (negative displacement)', () => {
    const p = refractionProfile({ surface: 'concave', bezel: 20, thickness: 20 })
    expect(p.magnitudes.slice(5, 100).some((m) => m < 0)).toBe(true)
  })
  it('the lip is its own variation: a convex (inward) rim over a concave (outward) interior — not a concave', () => {
    const lip = refractionProfile({ surface: 'lip', bezel: 20, thickness: 20, minScale: -Infinity })
    const concave = refractionProfile({ surface: 'concave', bezel: 20, thickness: 20, minScale: -Infinity })
    const half = Math.floor(lip.magnitudes.length / 2)
    // The lip's outer band bends inward (a dome rim) where the concave bends outward everywhere.
    expect(Math.max(...lip.magnitudes.slice(0, half))).toBeGreaterThan(0)
    expect(Math.max(...concave.magnitudes.slice(0, half))).toBeLessThan(0)
    // And its interior reaches outward like the concave (the centre zooms out).
    expect(Math.min(...lip.magnitudes.slice(half))).toBeLessThan(0)
    expect(lip.magnitudes).not.toEqual(concave.magnitudes)
    // At knob proportions the lip folds no matter the guard: the convex rim flattens into the
    // concave valley and the whole bezel reads outward (the hollow ring that retired it from the
    // switch in §9) — controls compose it from a convex bevel + a minifying lens instead.
    const knob = refractionProfile({ surface: 'lip', bezel: 10, thickness: 14 })
    expect(minScaleOf(knob, 10)).toBeGreaterThanOrEqual(0.25 - 1e-9)
    expect(knob.magnitudes.filter((m) => m < 0).length).toBeGreaterThan(knob.magnitudes.length * 0.9)
  })
  it('no refraction when glass has the same index as air', () => {
    const p = refractionProfile({ bezel: 20, thickness: 20, ior: 1 })
    expect(p.maxDisplacement).toBeCloseTo(0, 10)
  })
  it('flat top (end of bezel) does not displace', () => {
    const p = refractionProfile({ bezel: 20, thickness: 20 })
    expect(Math.abs(p.magnitudes.at(-1)!)).toBeLessThan(p.maxDisplacement * 0.05)
  })
  /** The local image scale across the bezel, 1 + dd/ds (s in px from the edge inward). Below 0 the backdrop folds over. */
  const minScaleOf = (p: { magnitudes: number[] }, bezel: number) => {
    const m = p.magnitudes
    const ds = bezel / (m.length - 1)
    let min = Infinity
    for (let i = 1; i < m.length - 1; i++) min = Math.min(min, 1 + (m[i + 1]! - m[i - 1]!) / (2 * ds))
    return min
  }
  // Every bevel-proportioned glass the library ships (bezel, thickness): tab bar, tab lens, toolbar,
  // slider, default, story lens — all convex squircles, all fold raw and are clamped by the guard.
  // The convex-circle thumbs (switch, radio, slider) do not fold at their proportions and are not
  // listed. The lip is NOT shipped (its knob proportions fold; see the lip test below).
  const shipped = [[16, 24, 'convex-squircle'], [12, 16, 'convex-squircle'], [14, 22, 'convex-squircle'], [12, 18, 'convex-squircle'], [18, 28, 'convex-squircle'], [40, 48, 'convex-squircle']] as const
  it('raw ray tracing folds the backdrop over near the rim of steep glass (a mirrored band, like a crystal ball)', () => {
    for (const [bezel, thickness, surface] of shipped) {
      expect(minScaleOf(refractionProfile({ surface, bezel, thickness, minScale: -Infinity }), bezel)).toBeLessThan(0)
    }
  })
  it('by default no glass folds: the local scale stays at or above 0.25 everywhere', () => {
    for (const [bezel, thickness, surface] of shipped) {
      expect(minScaleOf(refractionProfile({ surface, bezel, thickness }), bezel)).toBeGreaterThanOrEqual(0.25 - 1e-9)
    }
    expect(minScaleOf(refractionProfile({ bezel: 16, thickness: 24, minScale: 0.5 }), 16)).toBeGreaterThanOrEqual(0.5 - 1e-9)
  })
  it('the clamp keeps the physical curve where it does not fold, and stays convex (inward) for convex glass', () => {
    const raw = refractionProfile({ bezel: 16, thickness: 24, minScale: -Infinity }).magnitudes
    const p = refractionProfile({ bezel: 16, thickness: 24 })
    expect(p.magnitudes.slice(80)).toEqual(raw.slice(80)) // the gentle inner half is untouched
    expect(p.magnitudes.every((m, i) => m <= raw[i]! + 1e-12)).toBe(true) // only ever reduced
    expect(p.magnitudes.slice(1).every((m) => m > 0)).toBe(true)
    expect(p.maxDisplacement).toBeGreaterThan(5) // still a clearly visible bend (7.4 px)
    expect(p.maxDisplacement).toBeLessThan(raw.reduce((a, b) => Math.max(a, b)))
  })
})

describe('rounded-rect border query', () => {
  it('reports inset distance and outward normals', () => {
    const left = roundedRectBorder(1, 50, 200, 100, 20)
    expect(left.inset).toBeCloseTo(1, 6)
    expect(left.nx).toBe(-1)
    const center = roundedRectBorder(100, 50, 200, 100, 20)
    expect(center.inset).toBeCloseTo(50, 6)
    const outside = roundedRectBorder(-5, 50, 200, 100, 20)
    expect(outside.inset).toBeLessThan(0)
  })
})

describe('displacement map', () => {
  const profile = refractionProfile({ bezel: 16, thickness: 24 })
  const map = createDisplacementMap({ width: 120, height: 60, radius: 30, bezel: 16, profile })
  const px = (x: number, y: number) => {
    const i = (y * map.width + x) * 4
    return [map.data[i]!, map.data[i + 1]!, map.data[i + 2]!, map.data[i + 3]!]
  }

  it('has the right size and a physically-correct filter scale', () => {
    expect(map.data.length).toBe(120 * 60 * 4)
    expect(map.scale).toBeCloseTo(profile.maxDisplacement * 2, 10)
  })
  it('axes bends each axis on its own: a saddle points inward on its convex axis, outward (shorter) on its concave one', () => {
    expect(createDisplacementMap({ width: 120, height: 60, radius: 30, bezel: 16, profile, axes: [1, 1] }).data).toEqual(map.data)
    const s = createDisplacementMap({ width: 120, height: 60, radius: 30, bezel: 16, profile, axes: [1, -0.6] })
    expect(s.scale).toBe(map.scale)
    const sp = (x: number, y: number) => [s.data[(y * 120 + x) * 4]!, s.data[(y * 120 + x) * 4 + 1]!]
    // At a round end's equator the true normal leans ~1° off the axis, and the bend follows the
    // rim's direction, so the push is trimmed by that lean's share (~0.06%): within a byte.
    expect(Math.abs(sp(3, 30)[0]! - px(3, 30)[0]!)).toBeLessThanOrEqual(1) // left end: inward as before
    expect(Math.abs(sp(116, 30)[0]! - px(116, 30)[0]!)).toBeLessThanOrEqual(1)
    expect(sp(60, 3)[1]).toBeLessThan(128) // top edge: outward (−y)
    expect(sp(60, 56)[1]).toBeGreaterThan(128) // bottom edge: outward (+y)
    expect(128 - sp(60, 3)[1]!).toBeCloseTo((px(60, 3)[1]! - 128) * 0.6, -0.5)
    expect(sp(60, 30)).toEqual([128, 128])
  })
  it('blends a saddle round each corner along the normal: no sideways push, a smooth sign change', () => {
    // Around the top-left corner arc (radius 20, centred (20, 20)) of a saddle `[1, -0.6]`: the rim
    // turns from the convex x side to the concave y side. The bend must stay along the normal (the
    // old per-axis component scaling pushed sideways round the corner, as strongly as the bend
    // itself) and pass smoothly from inward to outward through zero on the diagonal.
    const s = createDisplacementMap({ width: 120, height: 60, radius: 20, bezel: 16, profile, axes: [1, -0.6] })
    const v = (x: number, y: number) => {
      const i = (y * 120 + x) * 4
      return [s.data[i]! - 128, s.data[i + 1]! - 128] as const
    }
    const inset = 8 // mid-bezel, where the push is strongest
    const r = 20
    // Bilinear read of the map at an exact point (pixel centres sit at +0.5), in push units.
    const sample = (x: number, y: number) => {
      const gx = x - 0.5
      const gy = y - 0.5
      const x0 = Math.floor(gx)
      const y0 = Math.floor(gy)
      const fx = gx - x0
      const fy = gy - y0
      const ch = (px: number, py: number, k: number) => s.data[(py * 120 + px) * 4 + k]! - 128
      const lerp = (a: number, b: number, t: number) => a + (b - a) * t
      const vx = lerp(lerp(ch(x0, y0, 0), ch(x0 + 1, y0, 0), fx), lerp(ch(x0, y0 + 1, 0), ch(x0 + 1, y0 + 1, 0), fx), fy) / 127
      const vy = lerp(lerp(ch(x0, y0, 1), ch(x0 + 1, y0, 1), fx), lerp(ch(x0, y0 + 1, 1), ch(x0 + 1, y0 + 1, 1), fx), fy) / 127
      return [vx, vy] as const
    }
    const samples = Array.from({ length: 19 }, (_, k) => {
      const a = (Math.PI / 2) * (k / 18) // 0 = facing left (−x) … 90° = facing up (−y)
      const ux = -Math.cos(a)
      const uy = -Math.sin(a)
      const [vx, vy] = sample(20 + ux * (r - inset), 20 + uy * (r - inset))
      return { radial: vx * ux + vy * uy, tangential: vx * -uy + vy * ux }
    })
    for (const q of samples) expect(Math.abs(q.tangential)).toBeLessThan(0.02) // along the normal (bilinear noise ≈ 0.004)
    expect(samples[0]!.radial).toBeLessThan(-0.1) // convex end: inward
    expect(samples[18]!.radial).toBeGreaterThan(0.1) // concave side: outward
    for (let k = 1; k < 19; k++) expect(samples[k]!.radial).toBeGreaterThanOrEqual(samples[k - 1]!.radial - 1e-9)
    const crossing = samples.findIndex((q) => q.radial > 0)
    expect(crossing).toBeGreaterThan(4) // the bend crosses zero well inside the arc, not at its ends
    expect(crossing).toBeLessThan(14)
  })
  it('is neutral (128,128) in the flat centre', () => {
    expect(px(60, 30).slice(0, 2)).toEqual([128, 128])
  })
  it('points inward on the left/right/top/bottom edges', () => {
    expect(px(3, 30)[0]).toBeGreaterThan(128) // left edge → +x
    expect(px(116, 30)[0]).toBeLessThan(128) // right edge → −x
    expect(px(60, 3)[1]).toBeGreaterThan(128) // top edge → +y
    expect(px(60, 56)[1]).toBeLessThan(128) // bottom edge → −y
  })
  it('is mirror-symmetric', () => {
    expect(px(3, 30)[0]! - 128).toBeCloseTo(128 - px(116, 30)[0]!, -0.5)
  })
})

describe('specular map', () => {
  it('lights the rim and leaves the centre transparent', () => {
    const data = createSpecularMap({ width: 100, height: 100, radius: 50, bezel: 20, angle: -90 })
    const alpha = (x: number, y: number) => data[(y * 100 + x) * 4 + 3]!
    expect(alpha(50, 50)).toBe(0)
    expect(alpha(50, 1)).toBeGreaterThan(100) // top faces light from the top
    expect(alpha(1, 50)).toBeLessThan(alpha(50, 1)) // sides are perpendicular → dimmer
  })
})

describe('smooth maps (interpolated profile)', () => {
  it('reads the profile between samples instead of snapping to the nearest one (no rings on wide bezels)', () => {
    const profile = { magnitudes: [10, 5, 0], maxDisplacement: 10, samples: 3 }
    const map = createDisplacementMap({ width: 100, height: 100, radius: 0, bezel: 18, profile })
    // Left edge, pixel 4: inset 4.5 px = a quarter of the bezel → halfway between samples 0 and 1 → 7.5 px.
    const r = map.data[(50 * 100 + 4) * 4]!
    expect(r).toBe(Math.round(128 + 0.75 * 127)) // snapping would give sample 1 (0.5 → 192)
  })
})

describe('dispersion maps', () => {
  const profile = refractionProfile({ surface: 'convex-circle', bezel: 24, thickness: 18, minScale: 0.5 })
  const opts = { width: 92, height: 70, radius: 35, bezel: 24, profile, amount: 0.3 }
  const maps = createDispersionMaps(opts)
  const x = (d: Uint8ClampedArray, px: number, py = 35) => d[(py * 92 + px) * 4]! - 128 // left edge: +x inward

  it('red refracts more and blue less than green at the rim; one shared filter scale', () => {
    expect(maps.scale).toBeCloseTo(2 * profile.maxDisplacement * 1.3, 10)
    expect(x(maps.r, 1)).toBeGreaterThan(x(maps.g, 1))
    expect(x(maps.g, 1)).toBeGreaterThan(x(maps.b, 1))
    // At the very edge the split is close to ±amount of green's displacement.
    expect(x(maps.r, 0) / x(maps.g, 0)).toBeCloseTo(1.3, 1)
    expect(x(maps.b, 0) / x(maps.g, 0)).toBeCloseTo(0.7, 1)
  })
  it('only the outer band disperses (default bezel / 3): further in, all three channels agree', () => {
    for (const px of [9, 12, 18]) {
      expect(x(maps.r, px)).toBe(x(maps.g, px))
      expect(x(maps.b, px)).toBe(x(maps.g, px))
    }
    expect(x(maps.g, 12)).toBeGreaterThan(0) // …while the rim is still refracting there
    const wide = createDispersionMaps({ ...opts, band: 20 })
    expect(x(wide.r, 12)).toBeGreaterThan(x(wide.g, 12))
  })
  it('green is the plain map, on the dispersion scale', () => {
    const plain = createDisplacementMap(opts)
    const g = x(maps.g, 2) * 1.3
    expect(g).toBeCloseTo(plain.data[(35 * 92 + 2) * 4]! - 128, -0.5)
  })
  it('amount 0 gives three identical maps', () => {
    const none = createDispersionMaps({ ...opts, amount: 0 })
    expect(none.r).toEqual(none.g)
    expect(none.b).toEqual(none.g)
  })
})

describe('saddle fold guard (contract)', () => {
  // The tabs saddle's geometry: a 110 × 62 capsule, bezel 16, the clear regular material
  // (zoom 1.05), subtle dispersion — the composition that mirrored the backdrop across the
  // rim past the bar's ends (the convex side: lens zoom, then bevel, folds when their slopes
  // sum past 1; liquid-glass.md §23).
  const W = 110
  const H = 62
  const BEZEL = 16
  const profile = systemProfile({ bezel: BEZEL, bend: 1 })
  const axes = saddleAxes('x')
  const zoom = 1.05
  const contract = axesContract(axes, zoom)
  const guarded = createDispersionMaps({ width: W, height: H, radius: 31, bezel: BEZEL, profile, axes, contract, amount: 0.3 })
  const raw = createDispersionMaps({ width: W, height: H, radius: 31, bezel: BEZEL, profile, axes, amount: 0.3 })
  const lens = createLensMap({ width: W, height: H, axes })
  const ls = lensScale(lens.extent, zoom)
  const bs = guarded.scale

  // Composed sample position: the filter chain renders the backdrop at p + lens, then p + bevel.
  // Walking inward from a rim along `u`, the projected position `t + disp` must strictly increase —
  // a step that retreats inverts the mapping and mirrors the backdrop across a band (the folded rim).
  const walk = (arr: Uint8ClampedArray, from: readonly [number, number], u: readonly [number, number], bend = 1) => {
    const ul = Math.hypot(u[0], u[1])!
    const ux = u[0] / ul
    const uy = u[1] / ul
    let prev: number | null = null
    let worst = Infinity
    for (let s = 0; s <= BEZEL; s += 1) {
      const px = Math.round(from[0] + ux * s)
      const py = Math.round(from[1] + uy * s)
      const i = (py * W + px) * 4
      const dx = (ls * (lens.data[i]! - 128) + bs * bend * (arr[i]! - 128)) / 255
      const dy = (ls * (lens.data[i + 1]! - 128) + bs * bend * (arr[i + 1]! - 128)) / 255
      const along = (px - from[0]) * ux + (py - from[1]) * uy + dx * ux + dy * uy
      if (prev !== null) worst = Math.min(worst, along - prev)
      prev = along
    }
    return worst!
  }

  it('the composed convex rim (lens zoom, then bevel) never retreats — no mirrored band', () => {
    // Left rim, centre row: the convex side that folded.
    expect(walk(guarded.g, [1, 31], [1, 0])).toBeGreaterThanOrEqual(-0.05)
    // 45° into the top-left corner, where the two bends meet.
    expect(walk(guarded.g, [12, 12], [1, 1])).toBeGreaterThanOrEqual(-0.05)
    // Energised (live bend 1.15) still composes fold-free.
    expect(walk(guarded.g, [1, 31], [1, 0], 1.15)).toBeGreaterThanOrEqual(-0.05)
  })
  it('without the guard the same rim folds (the defect this guards against)', () => {
    expect(walk(raw.g, [1, 31], [1, 0])).toBeLessThan(-0.3)
  })
  it('the concave side is untouched: its outward reach is the raw profile', () => {
    // Top rim, centre column: the concave axis reaches outward and cannot fold; the guard
    // must not bend it.
    for (const py of [0, 2, 5]) {
      const i = (py * W + 55) * 4
      expect(guarded.g[i + 1]!).toBeCloseTo(raw.g[i + 1]!, 0)
    }
  })
  it('the cap only lowers the pull near the rim: the mid-band keeps the raw profile', () => {
    const at = (arr: Uint8ClampedArray, px: number) => arr[(31 * W + px) * 4]!
    expect(at(guarded.g, 1)).toBeLessThan(at(raw.g, 1)) // inward pull: a lower pull sits nearer 128
    expect(at(guarded.g, 12)).toBe(at(raw.g, 12))
  })
})

describe("the saddle's outward wrap (saddleAxesOutward)", () => {
  // The user's spec, third pass, with iOS 26 Beta 5/6 screenshots: the bar's edge lines must wrap
  // OUTWARD around the bubble's top, bottom and corners. That wrap needs the across rim to sample
  // inward (convex optics): a convex across rim pushes the edge lines away from the centre, while a
  // concave one pulls outside content in and bends them toward the centre — the pinch the user
  // rejected (measured: a line at source y 10 displays at y ≈ 7.5 convex, y ≈ 11 concave). The
  // shipped `saddle` therefore bends convex along BOTH axes (`saddleAxesOutward`), matching
  // `saddle-inverse`'s approved across rim byte for byte; `saddle-inverse` itself keeps
  // `saddleAxes` (the direct crossing) untouched.
  const W = 110
  const H = 62
  const BEZEL = 16
  const profile = systemProfile({ bezel: BEZEL, bend: 1 })
  const axes = saddleAxesOutward('x')
  const contract = axesContract(axes, 1.05)
  const outward = createDispersionMaps({ width: W, height: H, radius: 31, bezel: BEZEL, profile, axes, contract, cornerOutward: SADDLE_CORNER_OUTWARD, amount: 0.3 })
  const inverse = createDispersionMaps({ width: W, height: H, radius: 31, bezel: BEZEL, profile, axes: saddleAxes('y'), contract: axesContract(saddleAxes('y'), 1.05), amount: 0.3 })
  const direct = createDispersionMaps({ width: W, height: H, radius: 31, bezel: BEZEL, profile, axes, contract, amount: 0.3 })

  it('the across rim is byte-equal to saddle-inverse\'s approved outward wrap', () => {
    for (let py = 0; py < 16; py++) {
      for (let px = 40; px < 70; px++) {
        const i = (py * W + px) * 4
        expect(outward.g[i + 1]!).toBe(inverse.g[i + 1]!)
      }
    }
  })
  it('the ends magnify: the along rim samples inward (the inverse\'s reaches outward)', () => {
    const left = (arr: Uint8ClampedArray) => arr[(31 * W + 1) * 4]!
    expect(left(outward.g)).toBeGreaterThan(128) // pulled toward the centre (+x): magnify
    expect(left(inverse.g)).toBeLessThan(128) // reaches outward past the rim
    // The saddle's pull is the fold-capped convex 0.75; the inverse's reach is the uncapped 0.85.
    expect(left(outward.g) - 128).toBeGreaterThan(0)
    expect(left(outward.g) - 128).toBeLessThan(128 - left(inverse.g))
  })
  it('the bend is uniform round the rim (equal gains): corners ease with no crossing', () => {
    // Sample the pull along the inward normal on the TL corner arc at inset 8: the rim samples
    // inward at every angle, uniformly — no zero, no sign flip (the gradual transition the user
    // asked for, without the flat window's dead refraction).
    const pullAt = (deg: number) => {
      const rad = (deg * Math.PI) / 180
      const px = Math.round(31 - 23 * Math.cos(rad))
      const py = Math.round(31 - 23 * Math.sin(rad))
      const i = (py * W + px) * 4
      return ((outward.g[i]! - 128) / 127) * Math.cos(rad) + ((outward.g[i + 1]! - 128) / 127) * Math.sin(rad)
    }
    const pulls = [90, 67.5, 45, 22.5, 0].map(pullAt)
    for (const p of pulls) expect(p).toBeGreaterThan(0.04)
    expect(Math.max(...pulls) - Math.min(...pulls)).toBeLessThan(0.06)
  })
  it('the composed rim never folds on either axis (both are convex and capped)', () => {
    const lens = createLensMap({ width: W, height: H, axes })
    const ls = lensScale(lens.extent, 1.05)
    const walk = (from: readonly [number, number], u: readonly [number, number]) => {
      const ul = Math.hypot(u[0], u[1])!
      let prev: number | null = null
      let worst = Infinity
      for (let s = 0; s <= BEZEL; s += 1) {
        const px = Math.round(from[0] + (u[0] / ul) * s)
        const py = Math.round(from[1] + (u[1] / ul) * s)
        const i = (py * W + px) * 4
        const dx = (ls * (lens.data[i]! - 128) + outward.scale * (outward.g[i]! - 128)) / 255
        const dy = (ls * (lens.data[i + 1]! - 128) + outward.scale * (outward.g[i + 1]! - 128)) / 255
        const along = (px - from[0]) * (u[0] / ul) + (py - from[1]) * (u[1] / ul) + dx * (u[0] / ul) + dy * (u[1] / ul)
        if (prev !== null) worst = Math.min(worst, along - prev)
        prev = along
      }
      return worst!
    }
    expect(walk([1, 31], [1, 0])).toBeGreaterThanOrEqual(-0.05)
    expect(walk([55, 1], [0, 1])).toBeGreaterThanOrEqual(-0.05)
    expect(walk([12, 12], [1, 1])).toBeGreaterThanOrEqual(-0.05)
  })
  it('gamma 1 matches the direct blend; maps without cornerOutward are byte-identical', () => {
    const gamma1 = createDispersionMaps({ width: W, height: H, radius: 31, bezel: BEZEL, profile, axes, contract, cornerOutward: 1, amount: 0.3 })
    expect(gamma1.g).toEqual(direct.g)
    // A single-axis map (no saddle) ignores the option entirely.
    const plain = { width: W, height: H, radius: 31, bezel: BEZEL, profile, amount: 0.3 } as const
    expect(createDispersionMaps({ ...plain, cornerOutward: 2 }).g).toEqual(createDispersionMaps({ ...plain }).g)
  })
  it('saddleAxesOutward bends convex along both axes; saddleAxes keeps the direct crossing', () => {
    expect(SADDLE_ACROSS).toBe(0.75)
    expect(saddleAxesOutward('x')).toEqual([0.75, 0.75])
    expect(saddleAxesOutward('y')).toEqual([0.75, 0.75])
    expect(saddleAxes('x')).toEqual([0.75, -0.85])
    expect(saddleAxes('y')).toEqual([-0.85, 0.75])
  })
})
describe('per-rim bends (rimBends, the glass lab)', () => {
  // The glass lab drives a bend at eight points round the rim (T, TR, R, BR, B, BL, L, TL), each
  // −1 … 1 (+ convex / 0 flat / − concave), interpolated smoothly between neighbours — the user's
  // per-corner convex/concave/flat control. It replaces `axes`; the fold guard composes with it.
  const W = 110
  const H = 62
  const BEZEL = 16
  const profile = systemProfile({ bezel: BEZEL, bend: 1 })
  const contract = axesContract([0.75, 0.75], 1.05)
  const opts = { width: W, height: H, radius: 31, bezel: BEZEL, profile, contract, amount: 0.3 } as const
  const outward = (x: number, y: number, arr: Uint8ClampedArray) => {
    const i = (y * W + x) * 4
    return { x: (arr[i]! - 128) / 127, y: (arr[i + 1]! - 128) / 127 }
  }

  it('a uniform bend is the same inward pull at every rim angle', () => {
    const m = createDispersionMaps({ ...opts, rimBends: [0.75, 0.75, 0.75, 0.75, 0.75, 0.75, 0.75, 0.75] })
    // top side (pull toward −y: G below 128), left side (pull toward +x: R above 128), TL diagonal
    const top = outward(55, 2, m.g)
    const left = outward(2, 31, m.g)
    const diag = outward(10, 10, m.g) // on the TL arc (the capsule's ends are full semicircles)
    expect(top.y).toBeGreaterThan(0) // convex top: the pull points inward (down, +y)
    expect(left.x).toBeGreaterThan(0) // convex left: inward (+x)
    expect(diag.x).toBeGreaterThan(0)
    expect(diag.y).toBeGreaterThan(0)
    // uniform: the diagonal pull is the side pull rotated (both are pull·(nx,ny))
    const side = Math.hypot(top.x, top.y)
    const corner = Math.hypot(diag.x, diag.y)
    expect(Math.abs(side - corner) / side).toBeLessThan(0.15)
  })
  it('a concave point reaches outward; a flat point does not bend', () => {
    const all0 = createDispersionMaps({ ...opts, rimBends: [0, 0, 0, 0, 0, 0, 0, 0] })
    expect(outward(55, 2, all0.g).y).toBe(0)
    const allC = createDispersionMaps({ ...opts, rimBends: [-0.85, -0.85, -0.85, -0.85, -0.85, -0.85, -0.85, -0.85] })
    expect(outward(55, 2, allC.g).y).toBeLessThan(0) // concave top: reaches outward (up, −y)
    const mixed = createDispersionMaps({ ...opts, rimBends: [0.75, 0, -0.85, 0, 0.75, 0, -0.85, 0] })
    expect(outward(55, 2, mixed.g).y).toBeGreaterThan(0) // top convex: inward
    expect(outward(2, 31, mixed.g).x).toBeLessThan(0) // left concave: outward
  })
  it('the bend interpolates smoothly between neighbouring points', () => {
    const m = createDispersionMaps({ ...opts, rimBends: [1, 1, 1, 1, 1, 1, -1, -1] })
    // Walking the TL arc at constant inset from its top tangent (T = +1) toward the left centre
    // (L = −1, with TL = −1 too): the pull flips sign exactly once, halfway between the points,
    // and is eased there — well inside the full ±1.
    const proj = (deg: number) => {
      const rad = (deg * Math.PI) / 180
      const px = Math.round(31 + 25 * Math.cos(rad))
      const py = Math.round(31 + 25 * Math.sin(rad))
      const o = outward(px, py, m.g)
      return o.x * Math.cos(rad) + o.y * Math.sin(rad)
    }
    const signs: number[] = []
    for (let deg = 270; deg >= 180; deg -= 1) signs.push(Math.sign(proj(deg)))
    let flips = 0
    for (let i = 1; i < signs.length; i++) {
      if (signs[i] !== 0 && signs[i - 1] !== 0 && signs[i] !== signs[i - 1]) {
        // a flip only counts if it holds for 3 degrees (pixel rounding jitters at the crossing)
        const held = signs.slice(i, i + 3).every((s) => s === signs[i])
        if (held && signs[i - 1] !== signs[i]) flips++
      }
    }
    expect(flips).toBe(1)
    expect(Math.abs(proj(247.5))).toBeLessThan(0.4) // halfway between T and L: eased
  })
  it('the composed rim never folds with mixed convex points under the lens zoom', () => {
    const m = createDispersionMaps({ ...opts, rimBends: [0.75, 0.4, 1, 0.4, 0.75, 0.4, 1, 0.4] })
    const lens = createLensMap({ width: W, height: H, axes: [0.75, 0.75] })
    const ls = lensScale(lens.extent, 1.05)
    const walk = (from: readonly [number, number], u: readonly [number, number]) => {
      const ul = Math.hypot(u[0], u[1])!
      let prev: number | null = null
      let worst = Infinity
      for (let s = 0; s <= BEZEL; s += 1) {
        const px = Math.round(from[0] + (u[0] / ul) * s)
        const py = Math.round(from[1] + (u[1] / ul) * s)
        const i = (py * W + px) * 4
        const dx = (ls * (lens.data[i]! - 128) + m.scale * (m.g[i]! - 128)) / 255
        const dy = (ls * (lens.data[i + 1]! - 128) + m.scale * (m.g[i + 1]! - 128)) / 255
        const along = (px - from[0]) * (u[0] / ul) + (py - from[1]) * (u[1] / ul) + dx * (u[0] / ul) + dy * (u[1] / ul)
        if (prev !== null) worst = Math.min(worst, along - prev)
        prev = along
      }
      return worst!
    }
    expect(walk([1, 31], [1, 0])).toBeGreaterThanOrEqual(-0.05)
    expect(walk([55, 1], [0, 1])).toBeGreaterThanOrEqual(-0.05)
    expect(walk([12, 12], [1, 1])).toBeGreaterThanOrEqual(-0.05)
  })
  it('rimBends replaces the axes blend; maps without it are byte-identical', () => {
    const withAxes = createDispersionMaps({ ...opts, axes: [0.75, -0.85] })
    const without = createDispersionMaps(opts)
    expect(withAxes.g).not.toEqual(without.g)
    // A rimBends map is not the axes map either (the interpolation differs from nx² blending).
    const rim = createDispersionMaps({ ...opts, rimBends: [0.75, 0.75, -0.85, -0.85, 0.75, 0.75, -0.85, -0.85] })
    expect(rim.g).not.toEqual(withAxes.g)
    expect(rim.g).not.toEqual(without.g)
  })
})

describe('edge mask', () => {
  const data = createEdgeMask({ width: 92, height: 70, radius: 35, feather: 0.6 })
  const a = (px: number, py: number) => data[(py * 92 + px) * 4 + 3]!
  it('is opaque inside and soft at the outline: ~10 % on the edge, 50 % at 1.3 × feather', () => {
    expect(a(46, 35)).toBe(255)
    expect(a(46, 0)).toBeGreaterThan(40) // first pixel row: inset 0.5 px
    expect(a(46, 0)).toBeLessThan(140)
    expect(a(46, 1)).toBeGreaterThan(a(46, 0))
    expect(a(46, 3)).toBeGreaterThan(250)
  })
  it('follows the rounded outline (transparent outside the corner arc)', () => {
    expect(a(0, 0)).toBe(0)
    expect(a(91, 69)).toBe(0)
  })
  it('a larger feather is softer', () => {
    const soft = createEdgeMask({ width: 92, height: 70, radius: 35, feather: 1.5 })
    expect(soft[(1 * 92 + 46) * 4 + 3]!).toBeLessThan(a(46, 1))
  })
})

describe('specular soften', () => {
  it('fades the outermost pixels in, so the highlight peaks just inside the edge', () => {
    const hard = createSpecularMap({ width: 100, height: 100, radius: 50, bezel: 20, angle: -90 })
    const soft = createSpecularMap({ width: 100, height: 100, radius: 50, bezel: 20, angle: -90, soften: 1.2 })
    const alpha = (d: Uint8ClampedArray, y: number) => d[(y * 100 + 50) * 4 + 3]!
    expect(alpha(hard, 0)).toBeGreaterThan(alpha(hard, 1)) // hard: brightest on the edge pixel
    expect(alpha(soft, 0)).toBeLessThan(alpha(hard, 0))
    expect(alpha(soft, 1)).toBeGreaterThanOrEqual(alpha(soft, 0))
    expect(alpha(soft, 5)).toBe(alpha(hard, 5)) // unchanged further in
  })
})

describe('system bevel (the convex rim of Apple’s glass, as ported by Glisse)', () => {
  it('bevelBand: three tenths of the shorter side, at most 36 px', () => {
    expect(bevelBand(200, 60)).toBeCloseTo(18, 10)
    expect(bevelBand(400, 300)).toBe(36)
    expect(bevelBand(0, 50)).toBe(0)
  })

  it('reaches a whole band (× bend) in at the edge, half of it ~13 % in, nothing at the flat top', () => {
    const p = systemProfile({ bezel: 20 })
    expect(p.maxDisplacement).toBe(20)
    expect(p.magnitudes[0]).toBeCloseTo(20, 10)
    expect(p.magnitudes[p.samples - 1]).toBeCloseTo(0, 10)
    for (let i = 1; i < p.samples; i++) expect(p.magnitudes[i]!).toBeLessThanOrEqual(p.magnitudes[i - 1]!)
    // 1 − √((2 − x)x) = ½ at x = 1 − √¾ ≈ 0.134.
    const half = p.magnitudes[Math.round((1 - Math.sqrt(0.75)) * (p.samples - 1))]!
    expect(half).toBeGreaterThan(9)
    expect(half).toBeLessThan(11)
    expect(systemProfile({ bezel: 20, bend: 0.5 }).maxDisplacement).toBe(10)
    expect(systemProfile({ bezel: 20, bend: -1 }).maxDisplacement).toBe(0)
  })

  it('is far stronger at the rim than the ray-traced squircle at a moderate thickness (a thick, convex lens)', () => {
    const traced = refractionProfile({ bezel: 18, thickness: 28 })
    const system = systemProfile({ bezel: 18 })
    expect(system.magnitudes[2]!).toBeGreaterThan(traced.magnitudes[2]! * 1.5)
  })

  const W = 120
  const H = 60
  const map = createDisplacementMap({ width: W, height: H, radius: 30, bezel: 18, profile: systemProfile({ bezel: 18 }) })
  const px = (x: number, y: number) => {
    const i = (y * W + x) * 4
    return [map.data[i]! - 128, map.data[i + 1]! - 128]
  }

  it('samples inward on every side: the rim shows the backdrop from further in, squeezed into the edge', () => {
    expect(px(2, 30)[0]).toBeGreaterThan(0) // left edge → samples further right
    expect(px(117, 30)[0]).toBeLessThan(0)
    expect(px(60, 1)[1]).toBeGreaterThan(0)
    expect(px(60, 58)[1]).toBeLessThan(0)
    expect(px(60, 30)).toEqual([0, 0])
    expect(map.data[(30 * W + 60) * 4 + 3]).toBe(255)
  })

  it('turns smoothly through tight corners (no seam along the diagonal)', () => {
    // radius 4 < bezel 16: the true normal flips from the side's to the top's across the diagonal.
    const sq = createDisplacementMap({ width: 100, height: 100, radius: 4, bezel: 16, profile: systemProfile({ bezel: 16 }) })
    const at = (x: number, y: number) => {
      const i = (y * 100 + x) * 4
      return [sq.data[i]! - 128, sq.data[i + 1]! - 128]
    }
    const [ax, ay] = at(9, 10)
    const [bx, by] = at(10, 9)
    expect(Math.abs(ax! - bx!)).toBeLessThan(12)
    expect(Math.abs(ay! - by!)).toBeLessThan(12)
    expect(ax).toBeGreaterThan(0)
    expect(ay).toBeGreaterThan(0)
  })
})

describe('rim light map (a white overlay: alpha = light)', () => {
  const W = 200
  const H = 100
  const data = createRimLightMap({ width: W, height: H, radius: 30, bezel: 16 })
  const a = (x: number, y: number) => data[(y * W + x) * 4 + 3]!

  it('is white everywhere (premultiplied, the colour survives the canvas exactly); only the alpha carries light', () => {
    for (let i = 0; i < data.length; i += 4) expect([data[i], data[i + 1], data[i + 2]]).toEqual([255, 255, 255])
    expect(a(100, 50)).toBe(0) // the middle
    expect(a(0, 0)).toBe(0) // outside the rounded corner
  })

  it('the key light (upper left) outshines its echo on the opposite rim; the echo outshines the ambient', () => {
    const top = a(100, 0)
    const bottom = a(100, H - 1)
    expect(top).toBeGreaterThan(60)
    expect(bottom).toBeGreaterThan(0)
    expect(bottom).toBeLessThan(top)
    expect(a(0, 50)).toBe(top) // left and top face the upper-left light alike
    expect(a(W - 1, 50)).toBe(bottom)
    // The corner facing the light head-on is the brightest point of the rim (equal depth, square corners).
    const sq = createRimLightMap({ width: W, height: H, radius: 0, bezel: 16 })
    const sa = (x: number, y: number) => sq[(y * W + x) * 4 + 3]!
    expect(sa(4, 4)).toBeGreaterThan(sa(100, 4))
    expect(sa(W - 5, H - 5)).toBeLessThan(sa(4, 4))
    // Ambient: the corners across the light (upper right, lower left) still keep a dim line.
    const across = Math.max(...[...Array(12).keys()].map((i) => a(W - 10 - i, 9 + i)))
    expect(across).toBeGreaterThan(0)
    expect(across).toBeLessThan(bottom)
  })

  it('a fine line on the edge over a soft glow fading inward (7 % of the shorter side)', () => {
    expect(a(100, 0)).toBeGreaterThan(a(100, 3))
    expect(a(100, 3)).toBeGreaterThan(0)
    expect(a(100, 3)).toBeGreaterThan(a(100, 5))
    expect(a(100, 8)).toBe(0) // past the glow (7 px)
  })

  it('`hairlineAt` moves the line in (a feathered outline), so the light peaks just inside the edge', () => {
    const f = createRimLightMap({ width: W, height: H, radius: 30, bezel: 16, hairlineAt: 2, glow: 1.5 })
    const fa = (x: number, y: number) => f[(y * W + x) * 4 + 3]!
    expect(fa(100, 2)).toBeGreaterThan(fa(100, 0))
  })

  it('`resolution` renders a finer map of the same shape (a crisp line on dense screens)', () => {
    const hi = createRimLightMap({ width: W, height: H, radius: 30, bezel: 16, resolution: 2 })
    expect(hi.length).toBe(W * 2 * H * 2 * 4)
    const hiA = (x: number, y: number) => hi[(y * W * 2 + x) * 4 + 3]!
    expect(hiA(200, 0)).toBeGreaterThan(60)
    expect(hiA(200, 100)).toBe(0)
  })

  it('`angle` moves the key light; `fill` 0 and `ambient` 0 leave the far side unlit', () => {
    const fromBelow = createRimLightMap({ width: W, height: H, radius: 30, bezel: 16, angle: 90, fill: 0, ambient: 0 })
    const g = (x: number, y: number) => fromBelow[(y * W + x) * 4 + 3]!
    expect(g(100, H - 1)).toBeGreaterThan(60)
    expect(g(100, 0)).toBe(0)
  })
})
